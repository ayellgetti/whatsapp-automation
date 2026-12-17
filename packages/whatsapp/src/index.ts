import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  type WASocket,
  type WAMessage
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import pino from "pino";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export type IncomingMessage = {
  tenantId: string;
  jid: string;
  phoneNumber?: string; // real number when WhatsApp gives it (chats may be addressed by an anonymous @lid id)
  providerMessageId: string;
  text: string;
  timestamp: Date;
};

export type MessageHandler = (message: IncomingMessage) => Promise<void>;

export class BaileysGateway {
  private socket?: WASocket;
  private stopped = false;

  constructor(
    private readonly tenantId: string,
    private readonly authDir: string,
    private readonly onMessage: MessageHandler,
    private readonly onQr: (qr: string) => void,
    private readonly onStatus: (status: string) => void
  ) {}

  async start(): Promise<void> {
    this.stopped = false;
    await mkdir(this.authDir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);

    const sock = makeWASocket({
      auth: state,
      logger: pino({ level: "silent" }),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      getMessage: async () => undefined
    });
    this.socket = sock;
    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
      if (qr) this.onQr(qr);
      if (connection === "open") this.onStatus("CONNECTED");
      if (connection === "connecting") this.onStatus("CONNECTING");
      if (connection === "close") {
        const code = (lastDisconnect?.error as Boom | undefined)?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        console.log("WhatsApp closed, code:", code, (lastDisconnect?.error as Error | undefined)?.message);
        this.onStatus(loggedOut ? "LOGGED_OUT" : "DISCONNECTED");
        if (!loggedOut && !this.stopped) {
          setTimeout(() => void this.start(), 3000);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      for (const message of messages) {
        const parsed = this.parseMessage(message);
        if (parsed) await this.onMessage(parsed);
      }
    });
  }

  private parseMessage(message: WAMessage): IncomingMessage | null {
    if (!message.message || message.key.fromMe) return null;
    const jid = message.key.remoteJid;
    if (!jid || jid === "status@broadcast" || jid.endsWith("@g.us") || jid.endsWith("@newsletter")) return null;

    const content = message.message;
    const text =
      content.conversation ??
      content.extendedTextMessage?.text ??
      content.imageMessage?.caption ??
      content.videoMessage?.caption ??
      "";

    if (!text.trim()) return null;
    const alt = message.key.remoteJidAlt;
    const pnJid = jid.endsWith("@s.whatsapp.net") ? jid : alt?.endsWith("@s.whatsapp.net") ? alt : undefined;
    return {
      tenantId: this.tenantId,
      jid,
      phoneNumber: pnJid?.split("@")[0],
      providerMessageId: message.key.id ?? `${Date.now()}`,
      text: text.trim(),
      timestamp: new Date(Number(message.messageTimestamp ?? Math.floor(Date.now() / 1000)) * 1000)
    };
  }

  async sendText(jid: string, text: string): Promise<string | undefined> {
    if (!this.socket) throw new Error("WhatsApp socket is not initialized");
    const result = await this.socket.sendMessage(jid, { text });
    return result?.key.id;
  }

  async sendDocument(jid: string, url: string, fileName: string, mimetype: string): Promise<void> {
    if (!this.socket) throw new Error("WhatsApp socket is not initialized");
    await this.socket.sendMessage(jid, { document: { url }, fileName, mimetype });
  }

  /** Downloads the image and sends it as JPEG, because the site serves WebP, which WhatsApp can show as a sticker. */
  async sendImage(jid: string, url: string, caption?: string): Promise<void> {
    if (!this.socket) throw new Error("WhatsApp socket is not initialized");
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Image download failed (${res.status}): ${url}`);
    const image = await sharp(Buffer.from(await res.arrayBuffer())).jpeg({ quality: 85 }).toBuffer();
    await this.socket.sendMessage(jid, { image, caption });
  }

  async groupExists(groupName: string): Promise<boolean> {
    if (!this.socket) return false;
    const groups = await this.socket.groupFetchAllParticipating();
    return Object.values(groups).some(g => g.subject.trim().toLowerCase() === groupName.trim().toLowerCase());
  }

  /** Sends text to a group found by its exact name (case-insensitive). Throws if this number is not in that group. */
  async sendToGroup(groupName: string, text: string): Promise<void> {
    if (!this.socket) throw new Error("WhatsApp socket is not initialized");
    const groups = await this.socket.groupFetchAllParticipating();
    const want = groupName.trim().toLowerCase();
    const group = Object.values(groups).find(g => g.subject.trim().toLowerCase() === want);
    if (!group) throw new Error(`WhatsApp group "${groupName}" not found; is the linked number a member?`);
    await this.socket.sendMessage(group.id, { text });
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.socket?.end(undefined);
    this.socket = undefined;
    this.onStatus("DISCONNECTED");
  }
}
