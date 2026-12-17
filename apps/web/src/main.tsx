import React from "react";
import { createRoot } from "react-dom/client";
import { LayoutDashboard, MessageCircle, Users, CalendarDays, Workflow, Settings, Search, Bell } from "lucide-react";
import "./style.css";

function App() {
  const [page, setPage] = React.useState("Overview");
  const nav = [
    ["Overview", LayoutDashboard], ["Inbox", MessageCircle], ["Leads", Users],
    ["Bookings", CalendarDays], ["Automations", Workflow], ["Settings", Settings]
  ] as const;
  const [summary, setSummary] = React.useState({ totalLeads: 0, booked: 0, open: 0, pendingFollowups: 0 });
  const [tenant, setTenant] = React.useState(localStorage.getItem("tenantId") ?? "");
  const [wa, setWa] = React.useState("DISCONNECTED");
  const [convos, setConvos] = React.useState<any[]>([]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [msgs, setMsgs] = React.useState<any[]>([]);
  const api = React.useCallback((path: string) =>
    fetch(path, { headers: { "x-tenant-id": tenant } }).then(r => r.ok ? r.json() : Promise.reject(r.status)), [tenant]);
  // Dev-only: resolve the default tenant when none is stored.
  React.useEffect(() => {
    if (tenant) return;
    fetch("/api/dev/tenant").then(r => r.json()).then(t => { localStorage.setItem("tenantId", t.id); setTenant(t.id); }).catch(() => {});
  }, [tenant]);
  // Poll every 5s so new WhatsApp messages and status show up without a refresh.
  React.useEffect(() => {
    if (!tenant) return;
    const load = () => {
      api("/api/dashboard/summary").then(setSummary).catch(() => {});
      api("/api/whatsapp/status").then(d => setWa(d.status)).catch(() => setWa("API_OFFLINE"));
      api("/api/conversations").then(setConvos).catch(() => {});
      if (selected) api(`/api/conversations/${selected}/messages`).then(setMsgs).catch(() => {});
    };
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [tenant, api, selected]);
  const connected = wa === "CONNECTED";
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon">✦</span><div><b>ConvoCRM</b><small>Business messaging</small></div></div>
      <div className="tenant"><span className="avatar">E</span><div><b>Eternity Banquet</b><small>Workspace</small></div><span>⌄</span></div>
      <small className="nav-label">WORKSPACE</small>
      {nav.map(([name, Icon]) => <button key={name} className={`nav-item ${page===name?"active":""}`} onClick={()=>setPage(name)}><Icon size={18}/>{name}</button>)}
      <div className="sidebar-bottom"><div className="online-dot" style={{background: connected ? "#22c55e" : undefined}}/> {wa === "API_OFFLINE" ? "API offline" : connected ? "WhatsApp connected" : "WhatsApp disconnected"}</div>
    </aside>
    <main className="main">
      <header><div><span className="crumb">Workspace / </span><b>{page}</b></div><div className="header-actions"><button className="icon-btn"><Search/></button><button className="icon-btn"><Bell/></button><span className="avatar">A</span></div></header>
      <section className="content">
        {page!=="Inbox"&&<div className="welcome"><div><p className="eyebrow">THURSDAY · BUSINESS OVERVIEW</p><h1>{page}</h1><p className="muted">Manage customer conversations and convert enquiries into bookings.</p></div><button className="primary" onClick={()=>setPage("Leads")}>＋ Add lead</button></div>}
        {page==="Overview" ? <>
          <div className="cards">
            <Metric title="Total enquiries" value={summary.totalLeads} note="All captured leads"/>
            <Metric title="Open leads" value={summary.open} note="Need attention"/>
            <Metric title="Bookings" value={summary.booked} note="Confirmed leads"/>
            <Metric title="Pending follow-ups" value={summary.pendingFollowups} note="Scheduled actions"/>
          </div>
          <div className="panel-grid"><div className="panel"><div className="panel-head"><div><h3>Lead pipeline</h3><p className="muted">Track enquiries through your sales process</p></div><button className="light-btn" onClick={()=>setPage("Leads")}>View leads</button></div><div className="empty"><div className="empty-icon"><Users/></div><b>Your lead pipeline will appear here</b><p>Connect WhatsApp or add your first lead to get started.</p></div></div>
          <div className="panel"><h3>WhatsApp connection</h3><p className="muted">Status of the linked WhatsApp number.</p><div className="connect-box"><MessageCircle size={28}/><b>{connected ? "Connected" : wa === "API_OFFLINE" ? "API offline" : "Not connected"}</b><span>{connected ? "Receiving enquiries and replying automatically." : "Run the worker and scan the QR code shown in its terminal (WhatsApp → Linked Devices)."}</span></div></div></div>
        </> : page==="Inbox" ? <Inbox convos={convos} msgs={msgs} selected={selected} api={api} tenant={tenant}
          select={id=>{setSelected(id);setMsgs([]);}} refresh={()=>{api("/api/conversations").then(setConvos).catch(()=>{});if(selected)api(`/api/conversations/${selected}/messages`).then(setMsgs).catch(()=>{});}}/>
        : page==="Leads"||page==="Bookings" ? <Leads booked={page==="Bookings"} tenant={tenant} api={api}/>
        : <div className="panel"><h3>{page}</h3><p className="muted">This module is scaffolded for the next implementation phase. Connect the API and add tenant authentication before enabling business operations.</p></div>}
      </section>
    </main>
  </div>;
}
const STATUSES=["NEW","QUALIFIED","QUOTATION_SENT","FOLLOWUP","SITE_VISIT","NEGOTIATION","BOOKED","LOST"];
const pretty=(s:string)=>s.replace("_"," ").toLowerCase().replace(/^./,c=>c.toUpperCase());
function Leads({booked,tenant,api}:{booked:boolean;tenant:string;api:(p:string)=>Promise<any>}) {
  const [rows,setRows]=React.useState<any[]>([]);
  const [err,setErr]=React.useState("");
  const [f,setF]=React.useState({name:"",phone:"",eventType:"",eventDate:"",guests:""});
  const load=()=>api("/api/leads").then(setRows).catch(()=>setErr("Could not load. Check that the API is running."));
  React.useEffect(()=>{if(tenant)load()},[tenant]);
  const call=(path:string,method:string,body:object)=>fetch(path,{method,headers:{"x-tenant-id":tenant,"content-type":"application/json"},body:JSON.stringify(body)}).then(r=>{if(!r.ok)throw new Error(String(r.status))});
  const add=async(e:React.FormEvent)=>{
    e.preventDefault(); setErr("");
    try {
      await call("/api/leads","POST",{phone:f.phone.replace(/\D/g,""),name:f.name||undefined,eventType:f.eventType||undefined,
        eventDate:f.eventDate?new Date(f.eventDate).toISOString():undefined,expectedGuests:f.guests?Number(f.guests):undefined});
      setF({name:"",phone:"",eventType:"",eventDate:"",guests:""}); load();
    } catch { setErr("Could not add lead. Phone needs at least 8 digits."); }
  };
  const setStatus=(id:string,status:string)=>call(`/api/leads/${id}/status`,"PATCH",{status}).then(load).catch(()=>setErr("Could not update status."));
  const list=booked?rows.filter(r=>r.status==="BOOKED"):rows;
  const inp=(k:keyof typeof f,ph:string,type="text")=><input type={type} placeholder={ph} value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/>;
  return <div className="panel leads">
    {!booked&&<form className="lead-form" onSubmit={add}>{inp("name","Name")}{inp("phone","Phone (with country code)")}{inp("eventType","Event type")}{inp("eventDate","","date")}{inp("guests","Guests","number")}<button className="primary" disabled={f.phone.replace(/\D/g,"").length<8}>Add lead</button></form>}
    {err&&<p className="lead-err">{err}</p>}
    {list.length===0?<div className="empty"><b>{booked?"No bookings yet":"No leads yet"}</b><p>{booked?"Set a lead's status to Booked on the Leads page.":"Add one above or use “Make lead” in the Inbox."}</p></div>
    :<table><thead><tr><th>Customer</th><th>Phone</th><th>Event</th><th>Date</th><th>Guests</th><th>Status</th></tr></thead><tbody>
      {list.map(r=><tr key={r.id}><td>{r.customer.name??"—"}</td><td>+{r.customer.phone}</td><td>{r.eventType??"—"}</td><td>{r.eventDate?new Date(r.eventDate).toLocaleDateString():"—"}</td><td>{r.expectedGuests??"—"}</td>
        <td><select className={`st ${r.status}`} value={r.status} onChange={e=>setStatus(r.id,e.target.value)}>{STATUSES.map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></td></tr>)}
    </tbody></table>}
  </div>;
}
const label = (c: any) => c.customer.name ?? "+" + c.customer.phone;
const MODES = ["BOT", "HUMAN", "PAUSED"] as const;
const hue = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
const hm = (d: Date | string) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function Avatar({ c, size = 40 }: { c: any; size?: number }) {
  const n = label(c), h = hue(n);
  return <span className="av" style={{ width: size, height: size, background: `hsl(${h} 70% 92%)`, color: `hsl(${h} 55% 32%)`, fontSize: size * 0.4 }}>{n.replace("+", "").charAt(0).toUpperCase()}</span>;
}
function Inbox({convos,msgs,selected,select,tenant,refresh}:{convos:any[];msgs:any[];selected:string|null;select:(id:string)=>void;api:(p:string)=>Promise<any>;tenant:string;refresh:()=>void}) {
  const [text,setText]=React.useState("");
  const [err,setErr]=React.useState("");
  const [q,setQ]=React.useState("");
  const [pending,setPending]=React.useState<{id:number;text:string;convo:string}[]>([]);
  const box=React.useRef<HTMLDivElement>(null);
  const ta=React.useRef<HTMLTextAreaElement>(null);
  const c=convos.find(x=>x.id===selected);
  // Shared across agents: the server stores lastReadAt. Mark read when a chat is open and a newer customer message lands.
  const unread=(x:any)=>x.id===selected?0:(x.unread??0);
  const openUnread=c?.unread??0;
  const readSel=React.useRef<string|null>(null);
  React.useEffect(()=>{
    const opened=readSel.current!==selected; readSel.current=selected;
    if(selected&&(openUnread>0||opened)) fetch(`/api/conversations/${selected}/read`,{method:"POST",headers:{"x-tenant-id":tenant}}).then(refresh).catch(()=>{});
  },[selected,openUnread]);
  // Drop a pending bubble once the real message shows up in the thread.
  React.useEffect(()=>{setPending(p=>p.filter(x=>!msgs.some(m=>m.direction==="OUTBOUND"&&m.content===x.text&&Date.now()-new Date(m.createdAt).getTime()<120000)))},[msgs]);
  const mine=pending.filter(p=>p.convo===selected);
  // Follow new messages only if the reader is already near the bottom (or just opened the chat).
  const lastSel=React.useRef<string|null>(null);
  React.useEffect(()=>{
    const el=box.current; if(!el) return;
    const near=el.scrollHeight-el.scrollTop-el.clientHeight<140||lastSel.current!==selected;
    lastSel.current=selected;
    if(near) el.scrollTop=el.scrollHeight;
  },[msgs.length,mine.length,selected]);
  React.useEffect(()=>{setText("");setErr("");ta.current?.focus()},[selected]);
  React.useEffect(()=>{const t=ta.current; if(t){t.style.height="auto";t.style.height=Math.min(t.scrollHeight,120)+"px"}},[text]);
  const post=(path:string,method:string,body:object)=>fetch(path,{method,headers:{"x-tenant-id":tenant,"content-type":"application/json"},body:JSON.stringify(body)}).then(r=>{if(!r.ok)throw new Error(String(r.status))});
  const send=async()=>{
    const t=text.trim(); if(!t||!c) return;
    const p={id:Date.now(),text:t,convo:c.id};
    setErr(""); setText(""); setPending(x=>[...x,p]);
    try { await post(`/api/conversations/${c.id}/messages`,"POST",{text:t}); setTimeout(refresh,1000); setTimeout(refresh,3000); }
    catch { setPending(x=>x.filter(y=>y.id!==p.id)); setText(t); setErr("Message not sent. Check that the API is running."); }
  };
  const retry=(id:string)=>post(`/api/messages/${id}/retry`,"POST",{}).then(()=>{refresh();setTimeout(refresh,3000)}).catch(()=>setErr("Retry failed. Check that the API is running."));
  const setMode=(mode:string)=>c&&post(`/api/conversations/${c.id}/mode`,"PATCH",{mode}).then(refresh).catch(()=>setErr("Could not change mode"));
  const list=convos.filter(x=>(label(x)+" "+(x.messages[0]?.content??"")).toLowerCase().includes(q.toLowerCase()));
  const items=[...msgs.map(m=>({id:m.id as string,key:m.id,out:m.direction==="OUTBOUND",text:m.content,at:m.createdAt,status:m.status as string})),
    ...mine.map(p=>({id:"",key:"p"+p.id,out:true,text:p.text,at:new Date().toISOString(),status:"PENDING"}))];
  let lastDay="", prev:any=null;
  const hint=!c?"":c.mode==="BOT"?"Bot is replying automatically. Sending a message switches to Human.":c.mode==="HUMAN"?"You are handling this chat. The bot is off.":"Auto-replies are paused.";
  return <div className="chat">
    <aside className="chat-list">
      <div className="chat-list-head"><h2>Inbox</h2><span className="count">{convos.length}</span></div>
      <div className="search"><Search size={15}/><input placeholder="Search chats" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <div className="chat-rows">
        {convos.length===0 && <p className="muted pad">No conversations yet. Send a WhatsApp message to the linked number.</p>}
        {convos.length>0 && list.length===0 && <p className="muted pad">No chats match.</p>}
        {list.map(x=>{const last=x.messages[0]; return <button key={x.id} className={`chat-row ${selected===x.id?"active":""}`} onClick={()=>select(x.id)}>
          <Avatar c={x}/>
          <span className="chat-row-body">
            <span className="chat-row-top"><b className={unread(x)?"strong":""}>{label(x)}</b><small className={unread(x)?"new":""}>{hm(x.lastMessageAt)}</small></span>
            <span className="chat-row-sub"><span className="preview">{last?(last.direction==="OUTBOUND"?"You: ":"")+last.content:""}</span><span className="tags"><i className={`mode ${x.mode}`}>{x.mode}</i>{unread(x)>0&&<i className="unread" aria-label={`${unread(x)} unread`}>{unread(x)>9?"9+":unread(x)}</i>}</span></span>
          </span></button>})}
      </div>
    </aside>
    <section className="chat-pane">{!c ? <div className="chat-empty"><div className="empty-icon"><MessageCircle size={28}/></div><b>Select a conversation</b><p>Pick a chat on the left to read it and reply.</p></div> : <>
      <div className="chat-head"><Avatar c={c} size={40}/>
        <div className="chat-title"><b>{label(c)}</b><small className={`state ${c.mode}`}>{c.mode==="BOT"?"Bot active":c.mode==="HUMAN"?"Human handling":"Paused"}</small></div>
        <button className="light-btn" onClick={()=>post("/api/leads","POST",{phone:c.customer.phone,name:c.customer.name??undefined}).then(()=>setErr("Added to Leads.")).catch(()=>setErr("Could not create lead."))}>Make lead</button>
        <div className="seg" role="group" aria-label="Reply mode">{MODES.map(m=><button key={m} className={c.mode===m?"on":""} onClick={()=>setMode(m)}>{m==="BOT"?"Bot":m==="HUMAN"?"Human":"Pause"}</button>)}</div></div>
      <div className="chat-msgs" ref={box}>
        {items.length===0 && <div className="chat-empty"><p>No messages yet.</p></div>}
        {items.map(m=>{
          const d=new Date(m.at), day=d.toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long"});
          const show=day!==lastDay; lastDay=day;
          const first=show||!prev||prev.out!==m.out; prev=m;
          return <React.Fragment key={m.key}>{show&&<div className="day"><span>{day}</span></div>}
            <div className={`bubble ${m.out?"out":"in"} ${first?"first":""} ${m.status==="PENDING"||m.status==="QUEUED"?"pending":""}`}>
              <span className="txt">{m.text}</span>
              <span className="meta">{hm(m.at)}{m.out&&<em className={m.status==="FAILED"?"bad":""}>{m.status==="PENDING"||m.status==="QUEUED"?"🕓":m.status==="FAILED"?"not sent":"✓"}</em>}</span>
              {m.status==="FAILED"&&<button type="button" className="retry" onClick={()=>retry(m.id)}>↻ Retry</button>}
            </div></React.Fragment>})}
      </div>
      {err && <div className="chat-err" role="alert">{err}</div>}
      <div className="hint">{hint}</div>
      <form className="composer" onSubmit={e=>{e.preventDefault();void send();}}>
        <textarea ref={ta} rows={1} value={text} placeholder="Type a message" aria-label="Message"
          onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/>
        <button className="send" disabled={!text.trim()} aria-label="Send"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg></button>
      </form></>}
    </section></div>;
}
function Metric({title,value,note}:{title:string;value:number;note:string}) { return <div className="metric"><p>{title}</p><strong>{value}</strong><small>{note}</small></div> }
createRoot(document.getElementById("root")!).render(<App/>);
