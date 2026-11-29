import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import {
  LayoutDashboard,
  MessageSquareText,
  Users,
  CalendarDays,
  CarFront,
  FileText,
  Bot,
  ChartNoAxesCombined,
  PlugZap,
  Settings,
  LogOut,
  Search,
  Bell,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  Menu,
  X,
  Check,
  Clock,
  Phone,
  Mail,
  Plus,
  Filter,
  Send,
  ShieldCheck,
  Upload,
  Building2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ExternalLink,
  Copy,
  Target,
  TrendingUp,
  CalendarCheck,
  SlidersHorizontal,
  Download,
  MoreHorizontal,
} from "lucide-react";
import "./style.css";
const vehicles = [
  {
    id: "V-1042",
    name: "BMW 320i M Sport",
    year: 2022,
    price: 29950,
    km: "45,200",
    status: "Available",
    image:
      "https://images.unsplash.com/photo-1555215695-3004980ad54e?w=800&q=80",
    fuel: "Petrol",
    transmission: "Automatic",
  },
  {
    id: "V-1043",
    name: "Audi A4 Avant",
    year: 2021,
    price: 27450,
    km: "62,800",
    status: "Available",
    image:
      "https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?w=800&q=80",
    fuel: "Diesel",
    transmission: "Automatic",
  },
  {
    id: "V-1044",
    name: "Mercedes-Benz C 200",
    year: 2023,
    price: 36900,
    km: "28,500",
    status: "Reserved",
    image:
      "https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?w=800&q=80",
    fuel: "Hybrid",
    transmission: "Automatic",
  },
  {
    id: "V-1045",
    name: "Volkswagen Golf GTI",
    year: 2022,
    price: 31900,
    km: "37,100",
    status: "Available",
    image:
      "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?w=800&q=80",
    fuel: "Petrol",
    transmission: "Automatic",
  },
];
const initialLeads = [
  {
    id: 1,
    name: "Thomas de Vries",
    initials: "TV",
    channel: "WhatsApp",
    vehicle: "BMW 320i M Sport",
    score: 94,
    status: "Hot",
    stage: "Appointment booked",
    time: "5 min ago",
    phone: "+31 6 •••• 4821",
    notes: "Trade-in: 2018 VW Golf. Looking to purchase within 2 weeks.",
    owner: "Sophie",
    appointment: "Tomorrow, 10:30",
  },
  {
    id: 2,
    name: "Emma Janssen",
    initials: "EJ",
    channel: "Email",
    vehicle: "Audi A4 Avant",
    score: 86,
    status: "Hot",
    stage: "Offer requested",
    time: "18 min ago",
    phone: "+31 6 •••• 1743",
    notes: "Financing requested, budget €30,000.",
    owner: "Mark",
    appointment: "Not booked",
  },
  {
    id: 3,
    name: "Lucas Vermeer",
    initials: "LV",
    channel: "WhatsApp",
    vehicle: "Mercedes-Benz C 200",
    score: 71,
    status: "Warm",
    stage: "Qualifying",
    time: "42 min ago",
    phone: "+31 6 •••• 3290",
    notes: "Interested in weekend viewing.",
    owner: "Unassigned",
    appointment: "Not booked",
  },
  {
    id: 4,
    name: "Noor Bakker",
    initials: "NB",
    channel: "Email",
    vehicle: "Volkswagen Golf GTI",
    score: 52,
    status: "Warm",
    stage: "Follow-up",
    time: "2 hours ago",
    phone: "+31 6 •••• 7318",
    notes: "Comparing options; purchase in 2–3 months.",
    owner: "Sophie",
    appointment: "Not booked",
  },
  {
    id: 5,
    name: "David Peeters",
    initials: "DP",
    channel: "WhatsApp",
    vehicle: "Audi A4 Avant",
    score: 28,
    status: "Nurture",
    stage: "New inquiry",
    time: "Yesterday",
    phone: "+32 4 •••• 9120",
    notes: "Early research, no set budget.",
    owner: "Unassigned",
    appointment: "Not booked",
  },
];
const chartData = [
  { day: "Mon", inquiries: 18, qualified: 9 },
  { day: "Tue", inquiries: 25, qualified: 15 },
  { day: "Wed", inquiries: 22, qualified: 13 },
  { day: "Thu", inquiries: 31, qualified: 19 },
  { day: "Fri", inquiries: 28, qualified: 17 },
  { day: "Sat", inquiries: 38, qualified: 24 },
  { day: "Sun", inquiries: 33, qualified: 20 },
];
const nav = [
  ["Overview", LayoutDashboard],
  ["Conversations", MessageSquareText],
  ["Leads", Users],
  ["Appointments", CalendarDays],
  ["Inventory", CarFront],
  ["Offers", FileText],
  ["AI Agent", Bot],
  ["Analytics", ChartNoAxesCombined],
  ["Integrations", PlugZap],
  ["Team", UserRound],
  ["Settings", Settings],
];
const setupSteps = [
  "Dealership",
  "Inventory",
  "Channels",
  "Calendar",
  "AI Agent",
  "Launch",
];
const unreadCount = 5;
function leadStatus(l) {
  if (l.stage === "Appointment booked") return { label: "Booked", tone: "success" };
  if (l.stage === "Offer requested" || l.stage === "Follow-up")
    return { label: "Needs follow-up", tone: "warning" };
  if (l.stage === "Qualifying") return { label: "AI qualifying", tone: "neutral" };
  return { label: "New inquiry", tone: "neutral" };
}
function nextAction(l) {
  if (l.stage === "Offer requested") return { label: "Review offer", to: "Offers" };
  if (l.stage === "Appointment booked")
    return { label: "View appointment", to: "Appointments" };
  return { label: "Open conversation", to: "Conversations" };
}
function Logo({ light = false }) {
  return (
    <div className={"logo " + (light ? "logo-light" : "")}>
      <img
        src={light ? "/autologx-logo-light.png" : "/autologx-logo-dark.png"}
        alt="Autologx"
      />
    </div>
  );
}
function Badge({ children, tone = "neutral" }) {
  return <span className={"badge badge-" + tone}>{children}</span>;
}
function App() {
  const [screen, setScreen] = useState(
    () => localStorage.getItem("autologx_screen") || "login",
  );
  const [page, setPage] = useState("Overview");
  const [step, setStep] = useState(0);
  const [dealer, setDealer] = useState("Van Dijk Automotive");
  const [email, setEmail] = useState("demo@autologx.com");
  const [password, setPassword] = useState("demo1234");
  const [showPassword, setShowPassword] = useState(false);
  const [leads, setLeads] = useState(initialLeads);
  const [activeLead, setActiveLead] = useState(1);
  const [search, setSearch] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState("");
  const [connections, setConnections] = useState({
    inventory: false,
    whatsapp: false,
    email: false,
    calendar: false,
  });
  const [agentOn, setAgentOn] = useState(true);
  const [offerOpen, setOfferOpen] = useState(false);
  const [date, setDate] = useState("2026-11-12");
  const [time, setTime] = useState("10:30");
  const [appointments, setAppointments] = useState([
    {
      name: "Thomas de Vries",
      vehicle: "BMW 320i M Sport",
      date: "2026-11-12",
      time: "10:30",
      type: "Showroom visit",
    },
    {
      name: "Emma Janssen",
      vehicle: "Audi A4 Avant",
      date: "2026-11-12",
      time: "14:00",
      type: "Test drive",
    },
    {
      name: "Lucas Vermeer",
      vehicle: "Mercedes-Benz C 200",
      date: "2026-11-13",
      time: "11:00",
      type: "Showroom visit",
    },
  ]);
  const [offers, setOffers] = useState([
    {
      id: "OFF-001",
      lead: "Emma Janssen",
      vehicle: "Audi A4 Avant",
      amount: 27450,
      status: "Draft",
      date: "Nov 10, 2026",
    },
    {
      id: "OFF-002",
      lead: "Thomas de Vries",
      vehicle: "BMW 320i M Sport",
      amount: 29950,
      status: "Pending approval",
      date: "Nov 9, 2026",
    },
  ]);
  useEffect(() => localStorage.setItem("autologx_screen", screen), [screen]);
  const notify = (s) => {
    setToast(s);
    setTimeout(() => setToast(""), 3500);
  };
  const enter = () => {
    setScreen("app");
    setPage("Overview");
  };
  const selected = leads.find((l) => l.id === activeLead) || leads[0];
  const filtered = leads.filter((l) =>
    (l.name + " " + l.vehicle + " " + l.channel)
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const connect = (k) => {
    setConnections((p) => ({ ...p, [k]: !p[k] }));
    notify("Demo connection state updated. No external service was contacted.");
  };
  const metric = (label, value, change, Icon) => (
    <div className="metric">
      <div className="metric-top">
        <span>{label}</span>
        <div className="metric-icon">
          <Icon size={18} />
        </div>
      </div>
      <strong>{value}</strong>
      <span className="metric-foot">
        <span className="positive">{change}</span> vs. previous period
      </span>
    </div>
  );
  const title = (heading, sub, action) => (
    <div className="page-heading">
      <div>
        <h1>{heading}</h1>
        <p>{sub}</p>
      </div>
      {action}
    </div>
  );
  const leadTable = (items) => (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Lead</th>
            <th>Interested in</th>
            <th>Channel</th>
            <th>Score</th>
            <th>Status</th>
            <th>Next action</th>
          </tr>
        </thead>
        <tbody>
          {items.map((l) => {
            const st = leadStatus(l);
            const next = nextAction(l);
            return (
              <tr
                key={l.id}
                onClick={() => {
                  setActiveLead(l.id);
                  setPage("Leads");
                }}
                className="clickable"
              >
                <td>
                  <div className="person">
                    <span className="avatar">{l.initials}</span>
                    <span>
                      <b>{l.name}</b>
                      <small>{l.time}</small>
                    </span>
                  </div>
                </td>
                <td>{l.vehicle}</td>
                <td>
                  <span className="channel">
                    {l.channel === "WhatsApp" ? (
                      <MessageSquareText size={15} />
                    ) : (
                      <Mail size={15} />
                    )}{" "}
                    {l.channel}
                  </span>
                </td>
                <td>
                  <span className="score">
                    <b>{l.score}</b>
                    <span className="scorebar">
                      <i style={{ width: l.score + "%" }} />
                    </span>
                    <small>{l.status}</small>
                  </span>
                </td>
                <td>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </td>
                <td>
                  <button
                    className="row-action"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveLead(l.id);
                      if (next.to === "Offers") setOfferOpen(false);
                      setPage(next.to);
                    }}
                  >
                    {next.label} <ArrowRight size={14} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!items.length && <div className="empty">No matching leads found.</div>}
    </div>
  );
  const overview = () => {
    const attention = !agentOn
      ? {
          title: "Your AI sales agent is paused.",
          text: "New inquiries are not being answered automatically.",
          action: "Resume agent",
          to: "AI Agent",
        }
      : !connections.email
        ? {
            title: "Email channel disconnected.",
            text: "New email inquiries won’t be answered and 1 follow-up failed to send.",
            action: "Reconnect",
            to: "Integrations",
          }
        : !connections.whatsapp
          ? {
              title: "WhatsApp channel disconnected.",
              text: "New WhatsApp inquiries won’t be answered until it is reconnected.",
              action: "Reconnect",
              to: "Integrations",
            }
          : null;
    const activity = [
      [MessageSquareText, "Responded to new WhatsApp inquiry", "Lucas Vermeer · 2 min ago"],
      [CalendarCheck, "Booked BMW showroom appointment", "Thomas de Vries · 12 min ago", "Booked", "success"],
      [Target, "Qualified a high-intent buyer", "Emma Janssen · 25 min ago"],
      [FileText, "Prepared a draft vehicle offer", "Emma Janssen · 1 hour ago", "Needs follow-up", "warning"],
      [Mail, "Follow-up email not delivered", "Noor Bakker · 2 hours ago", "Failed", "danger"],
    ];
    return (
      <>
        {title(
          "Good morning, Alex 👋",
          `Here’s what’s happening at ${dealer} today.`,
          <button
            className="btn btn-primary"
            onClick={() => setPage("Conversations")}
          >
            <MessageSquareText size={17} /> Open inbox · {unreadCount} unread
          </button>,
        )}
        {attention && (
          <div className="notice notice-attention" role="status">
            <AlertCircle size={18} />
            <span>
              <b>{attention.title}</b> {attention.text}
            </span>
            <button onClick={() => setPage(attention.to)}>
              {attention.action} <ArrowRight size={14} />
            </button>
          </div>
        )}
        <div className="metrics">
          {metric("Total inquiries", "195", "+18.6%", MessageSquareText)}
          {metric("Qualified leads", "117", "+12.4%", Target)}
          {metric("Appointments booked", "32", "+8.2%", CalendarCheck)}
          {metric("Conversion rate", "16.4%", "+2.1%", TrendingUp)}
        </div>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Priority leads</h3>
              <p>Buyers who may need your attention</p>
            </div>
            <button className="link-btn" onClick={() => setPage("Leads")}>
              View all leads <ArrowRight size={15} />
            </button>
          </div>
          {leadTable(leads.slice(0, 4))}
        </section>
        <div className="dashboard-grid">
          <section className="panel chart-panel">
            <div className="panel-head">
              <div>
                <h3>Lead performance</h3>
                <p>Inquiries and qualified leads this week</p>
              </div>
              <Badge>Last 7 days</Badge>
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="grad1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2458D3" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="#2458D3" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#E3E8EF" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#5B6779", fontSize: 12 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#5B6779", fontSize: 12 }}
                  />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="inquiries"
                    stroke="#2458D3"
                    strokeWidth={3}
                    fill="url(#grad1)"
                  />
                  <Area
                    type="monotone"
                    dataKey="qualified"
                    stroke="#0F8A6A"
                    strokeWidth={2}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="legend">
              <span>
                <i className="legend-dot blue" />
                Inquiries
              </span>
              <span>
                <i className="legend-dot green" />
                Qualified leads
              </span>
            </div>
          </section>
          <section className="panel activity-panel">
            <div className="panel-head">
              <div>
                <h3>AI activity</h3>
                <p>What the agent has done recently</p>
              </div>
              <Badge>Demo data</Badge>
            </div>
            {activity.map(([Icon, a, b, label, tone], i) => (
              <div className="activity" key={i}>
                <span className="activity-icon">
                  <Icon size={17} />
                </span>
                <div>
                  <b>{a}</b>
                  <small>{b}</small>
                </div>
                {label && <Badge tone={tone}>{label}</Badge>}
              </div>
            ))}
          </section>
        </div>
      </>
    );
  };
  const leadsPage = () => (
    <>
      {title(
        "Leads",
        "Every conversation, qualified and prioritized.",
        <button
          className="btn btn-outline"
          onClick={() =>
            notify("Demo: lead export is not connected to a backend.")
          }
        >
          <Download size={16} /> Export
        </button>,
      )}
      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <h3>
              All leads <span className="muted">({leads.length})</span>
            </h3>
            <div className="searchbox">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search leads"
              />
            </div>
          </div>
          <div className="lead-list">
            {filtered.map((l) => (
              <button
                key={l.id}
                className={"lead-item " + (l.id === activeLead ? "active" : "")}
                onClick={() => setActiveLead(l.id)}
              >
                <span className="avatar">{l.initials}</span>
                <span className="lead-item-info">
                  <b>{l.name}</b>
                  <small>{l.vehicle}</small>
                  <small>{l.time}</small>
                </span>
                <Badge>
                  {l.score}
                </Badge>
              </button>
            ))}
          </div>
        </section>
        <section className="panel lead-detail">
          <div className="panel-head">
            <h3>Lead details</h3>
            <Badge>
              {selected.status} lead · {selected.score}/100
            </Badge>
          </div>
          <div className="profile">
            <span className="avatar avatar-lg">{selected.initials}</span>
            <div>
              <h2>{selected.name}</h2>
              <p>
                {selected.phone} · {selected.channel}
              </p>
            </div>
          </div>
          <div className="detail-grid">
            <div>
              <small>Vehicle interest</small>
              <b>{selected.vehicle}</b>
            </div>
            <div>
              <small>Current stage</small>
              <b>{selected.stage}</b>
            </div>
            <div>
              <small>Assigned to</small>
              <b>{selected.owner}</b>
            </div>
            <div>
              <small>Appointment</small>
              <b>{selected.appointment}</b>
            </div>
          </div>
          <h4>AI qualification summary</h4>
          <p className="summary">{selected.notes}</p>
          <h4>Next best action</h4>
          <p className="summary">
            {selected.score >= 80
              ? "Contact this buyer to confirm their requirements and approve the draft offer."
              : "Continue qualification and suggest a suitable showroom appointment."}
          </p>
          <div className="actions">
            <button
              className="btn btn-primary"
              onClick={() => {
                setPage("Conversations");
              }}
            >
              <MessageSquareText size={16} /> View conversation
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                setOfferOpen(true);
                setPage("Offers");
              }}
            >
              <FileText size={16} /> Draft offer
            </button>
          </div>
        </section>
      </div>
    </>
  );
  const conversations = () => (
    <>
      {title(
        "Conversations",
        "All customer inquiries in one AI-powered inbox.",
        <Badge tone="success">
          AI answering {agentOn ? "enabled" : "paused"}
        </Badge>,
      )}
      <div className="inbox">
        <div className="inbox-list">
          <div className="inbox-search">
            <Search size={17} />
            <input
              placeholder="Search conversations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {filtered.map((l) => (
            <button
              className={
                "conversation-item " + (activeLead === l.id ? "active" : "")
              }
              key={l.id}
              onClick={() => setActiveLead(l.id)}
            >
              <span className="avatar">{l.initials}</span>
              <span>
                <b>{l.name}</b>
                <small>{l.vehicle}</small>
                <small>
                  {l.channel} · {l.time}
                </small>
              </span>
              <span className="small-score">{l.score}</span>
            </button>
          ))}
        </div>
        <div className="chat-area">
          <div className="chat-header">
            <span className="avatar">{selected.initials}</span>
            <div>
              <b>{selected.name}</b>
              <small>
                {selected.channel} · {selected.vehicle}
              </small>
            </div>
            <Badge tone="success">AI handled</Badge>
          </div>
          <div className="chat-messages">
            <div className="date-divider">Today</div>
            <div className="bubble customer">
              Hi, is the {selected.vehicle} still available? I'd like some more
              information.
            </div>
            <div className="bubble agent">
              Hello {selected.name.split(" ")[0]}! Thanks for your interest. I
              can help with specifications, financing options, and arranging a
              visit. Would you like to book a showroom appointment?
            </div>
            <div className="bubble customer">
              Yes, I'm interested. {selected.notes}
            </div>
            <div className="bubble agent">
              Thanks! I've recorded your preferences and will help coordinate
              the next step with our sales team.
            </div>
          </div>
          <div className="chat-compose">
            <input
              placeholder="Type a demo message…"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  notify("Demo only: message was not sent.");
                  e.target.value = "";
                }
              }}
            />
            <button
              className="btn btn-primary"
              onClick={() => notify("Demo only: message was not sent.")}
            >
              <Send size={18} />
            </button>
          </div>
        </div>
        <div className="chat-context">
          <h3>Lead intelligence</h3>
          <div className="score-circle">
            {selected.score}
            <small>/100</small>
          </div>
          <p className="center muted">Qualification score</p>
          <hr />
          <small>Interested vehicle</small>
          <b>{selected.vehicle}</b>
          <small>Sales stage</small>
          <b>{selected.stage}</b>
          <small>AI summary</small>
          <p>{selected.notes}</p>
          <button
            className="btn btn-outline full"
            onClick={() => setPage("Leads")}
          >
            Open lead profile
          </button>
        </div>
      </div>
    </>
  );
  const appointmentsPage = () => (
    <>
      {title(
        "Appointments",
        "Showroom visits and test drives coordinated by Autologx.",
        <button
          className="btn btn-primary"
          onClick={() => {
            setActiveLead(leads[0].id);
            notify("Select a lead and appointment time below.");
          }}
        >
          <Plus size={16} /> New appointment
        </button>,
      )}
      <div className="metrics mini">
        {metric(
          "Upcoming appointments",
          String(appointments.length),
          "+2",
          CalendarDays,
        )}
        {metric("Test drives", "12", "+3", CarFront)}
        {metric("Show-up rate", "84%", "+5%", CheckCircle2)}
      </div>
      <section className="panel">
        <div className="panel-head">
          <h3>Appointment schedule</h3>
          <Badge>Demo calendar</Badge>
        </div>
        <div className="appointment-list">
          {appointments.map((a, i) => (
            <div className="appointment" key={i}>
              <div className="date-tile">
                <strong>{new Date(a.date + "T12:00:00").getDate()}</strong>
                <small>
                  {new Date(a.date + "T12:00:00").toLocaleDateString("en-US", {
                    month: "short",
                  })}
                </small>
              </div>
              <div>
                <b>{a.name}</b>
                <small>
                  {a.vehicle} · {a.type}
                </small>
              </div>
              <Badge tone="info">
                <Clock size={13} /> {a.time}
              </Badge>
            </div>
          ))}
        </div>
      </section>
      <section className="panel booking">
        <h3>Book a demo appointment</h3>
        <div className="form-grid">
          <label>
            Customer
            <select
              value={activeLead}
              onChange={(e) => setActiveLead(Number(e.target.value))}
            >
              {leads.map((l) => (
                <option value={l.id} key={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Time
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </label>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            if (appointments.some((a) => a.date === date && a.time === time)) {
              notify("That time is already booked in the demo calendar.");
              return;
            }
            setAppointments((a) => [
              ...a,
              {
                name: selected.name,
                vehicle: selected.vehicle,
                date,
                time,
                type: "Showroom visit",
              },
            ]);
            notify(
              "Demo appointment added locally. No external calendar was updated.",
            );
          }}
        >
          <CalendarCheck size={16} /> Add appointment
        </button>
      </section>
    </>
  );
  const inventory = () => (
    <>
      {title(
        "Vehicle inventory",
        "Synced vehicle listings available to your AI sales agent.",
        <button
          className="btn btn-outline"
          onClick={() =>
            notify(
              "Demo inventory refreshed. Connect a real provider during onboarding.",
            )
          }
        >
          <RefreshCw size={16} /> Refresh stock
        </button>,
      )}
      <div className="inventory-stats">
        <Badge tone="success">
          {vehicles.filter((v) => v.status === "Available").length} available
        </Badge>
        <Badge tone="warning">1 reserved</Badge>
        <Badge>Last demo sync: 5 minutes ago</Badge>
      </div>
      <div className="vehicle-grid">
        {vehicles.map((v) => (
          <div className="vehicle-card" key={v.id}>
            <img src={v.image} alt={v.name} />
            <div className="vehicle-content">
              <div className="vehicle-title">
                <h3>{v.name}</h3>
                <Badge tone={v.status === "Available" ? "success" : "warning"}>
                  {v.status}
                </Badge>
              </div>
              <p>
                {v.year} · {v.km} km · {v.fuel}
              </p>
              <strong>€{v.price.toLocaleString("en-US")}</strong>
              <div className="vehicle-footer">
                <span>{v.id}</span>
                <button
                  className="link-btn"
                  onClick={() => notify("Vehicle details are sample data.")}
                >
                  Details <ArrowUpRight size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
  const offersPage = () => (
    <>
      {title(
        "Offers",
        "Prepare and review personalized vehicle proposals.",
        <button
          className="btn btn-primary"
          onClick={() => setOfferOpen(!offerOpen)}
        >
          <Plus size={16} /> Create draft offer
        </button>,
      )}
      {offerOpen && (
        <section className="panel offer-editor">
          <div className="panel-head">
            <h3>New offer draft</h3>
            <button className="icon-btn" onClick={() => setOfferOpen(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="form-grid">
            <label>
              Customer
              <select
                value={activeLead}
                onChange={(e) => setActiveLead(Number(e.target.value))}
              >
                {leads.map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Vehicle
              <select id="offer-vehicle">
                {vehicles.map((v) => (
                  <option value={v.id} key={v.id}>
                    {v.name} — €{v.price.toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Additional notes
            <textarea
              rows="3"
              placeholder="Financing conditions, trade-in, accessories, approval notes…"
            />
          </label>
          <button
            className="btn btn-primary"
            onClick={() => {
              const id = document.getElementById("offer-vehicle").value;
              const v = vehicles.find((v) => v.id === id);
              setOffers((p) => [
                {
                  id: "OFF-" + String(p.length + 1).padStart(3, "0"),
                  lead: selected.name,
                  vehicle: v.name,
                  amount: v.price,
                  status: "Draft",
                  date: "Nov 10, 2026",
                },
                ...p,
              ]);
              setOfferOpen(false);
              notify(
                "Draft offer created locally; salesperson approval is required.",
              );
            }}
          >
            <FileText size={16} /> Save draft
          </button>
        </section>
      )}
      <section className="panel">
        <div className="panel-head">
          <h3>Offer pipeline</h3>
          <Badge>{offers.length} offers</Badge>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Offer ID</th>
                <th>Customer</th>
                <th>Vehicle</th>
                <th>Value</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => (
                <tr key={o.id}>
                  <td>
                    <b>{o.id}</b>
                  </td>
                  <td>{o.lead}</td>
                  <td>{o.vehicle}</td>
                  <td>€{o.amount.toLocaleString()}</td>
                  <td>
                    <Badge tone="warning">{o.status}</Badge>
                  </td>
                  <td>{o.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
  const agentPage = () => (
    <>
      {title(
        "AI Sales Agent",
        "Control how Autologx qualifies leads and responds to buyers.",
        <Badge tone={agentOn ? "success" : "warning"}>
          {agentOn ? "Active" : "Paused"}
        </Badge>,
      )}
      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <h3>Agent status</h3>
            <Bot size={21} />
          </div>
          <div className="setting-row">
            <div>
              <b>Autonomous responses</b>
              <p>Automatically respond to incoming inquiries</p>
            </div>
            <button
              className={"toggle " + (agentOn ? "on" : "")}
              onClick={() => {
                setAgentOn(!agentOn);
                notify("Demo agent status changed locally.");
              }}
              aria-label="Toggle agent"
            >
              <i />
            </button>
          </div>
          <div className="setting-row">
            <div>
              <b>Salesperson approval for offers</b>
              <p>Keep all pricing and discounts under human control</p>
            </div>
            <Badge tone="success">Required</Badge>
          </div>
          <div className="setting-row">
            <div>
              <b>Handoff threshold</b>
              <p>Notify sales when a lead reaches this score</p>
            </div>
            <Badge>80 / 100</Badge>
          </div>
          <h4>Lead qualification criteria</h4>
          {[
            "Vehicle preference and availability",
            "Budget and financing intent",
            "Purchase timeframe",
            "Trade-in vehicle details",
            "Preferred showroom appointment",
          ].map((t) => (
            <div className="checkline" key={t}>
              <CheckCircle2 size={17} />
              {t}
            </div>
          ))}
        </section>
        <section className="panel">
          <h3>Agent instructions</h3>
          <p className="muted">
            These demo rules illustrate the tone and guardrails.
          </p>
          <label>
            Personality
            <textarea
              rows="5"
              defaultValue="You are a friendly, knowledgeable automotive sales assistant. Respond clearly, ask one relevant question at a time, and offer helpful vehicle matches."
            />
          </label>
          <label>
            Sales policy
            <textarea
              rows="5"
              defaultValue="Never promise a discount, financing approval, trade-in valuation, or vehicle availability without verification. Prepare offers as drafts for human approval."
            />
          </label>
          <button
            className="btn btn-primary"
            onClick={() => notify("Demo settings saved for this session only.")}
          >
            Save agent settings
          </button>
        </section>
      </div>
    </>
  );
  const analytics = () => (
    <>
      {title(
        "Analytics",
        "Understand where leads come from and how they convert.",
        <Badge>Demo reporting · Last 7 days</Badge>,
      )}
      <div className="metrics">
        {metric("Total inquiries", "195", "+18.6%", MessageSquareText)}
        {metric("Qualified leads", "117", "+12.4%", Target)}
        {metric("Booked appointments", "32", "+8.2%", CalendarCheck)}
        {metric("Offers drafted", "18", "+4", FileText)}
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <h3>Weekly lead volume</h3>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="#edf0f5" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="inquiries" fill="#2458D3" radius={[5, 5, 0, 0]} />
                <Bar dataKey="qualified" fill="#0F8A6A" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel">
          <h3>Lead sources</h3>
          {[
            ["WhatsApp", 58],
            ["Email", 32],
            ["Website", 10],
          ].map(([n, v]) => (
            <div className="source-row" key={n}>
              <div>
                <b>{n}</b>
                <span>{v}%</span>
              </div>
              <div className="source-track">
                <i style={{ width: v + "%" }} />
              </div>
            </div>
          ))}
          <p className="muted small">
            Illustrative distribution; real tracking will require connected
            channel data.
          </p>
        </section>
      </div>
    </>
  );
  const integrations = () => (
    <>
      {title(
        "Integrations",
        "Connect the services that power your dealership workflow.",
        <button
          className="btn btn-outline"
          onClick={() => setScreen("onboard")}
        >
          <SlidersHorizontal size={16} /> Setup wizard
        </button>,
      )}
      <div className="integration-grid">
        {[
          [
            "inventory",
            "Vehicle inventory",
            "VWE, Mobilox, Autotelex or CSV/XML",
            CarFront,
          ],
          [
            "whatsapp",
            "WhatsApp Business",
            "Meta embedded signup",
            MessageSquareText,
          ],
          [
            "email",
            "Email inbox",
            "Google Workspace, Microsoft 365 or IMAP",
            Mail,
          ],
          [
            "calendar",
            "Calendar",
            "Google Calendar or Microsoft 365",
            CalendarDays,
          ],
        ].map(([k, n, desc, I]) => (
          <div className="panel integration" key={k}>
            <span className="integration-icon">
              <I size={23} />
            </span>
            <h3>{n}</h3>
            <p>{desc}</p>
            <Badge tone={connections[k] ? "success" : "neutral"}>
              {connections[k] ? "Demo connected" : "Not connected"}
            </Badge>
            <button className="btn btn-outline full" onClick={() => connect(k)}>
              {connections[k] ? "Disconnect demo" : "Simulate connection"}
            </button>
          </div>
        ))}
      </div>
      <div className="notice muted-notice">
        <AlertCircle size={18} /> This frontend uses simulated connection states
        only. No credentials, tokens or API calls are made.
      </div>
    </>
  );
  const team = () => (
    <>
      {title(
        "Sales team",
        "Manage sales assignments and handoffs.",
        <button
          className="btn btn-primary"
          onClick={() =>
            notify("Invitations require a backend. This is a frontend demo.")
          }
        >
          <Plus size={16} /> Invite teammate
        </button>,
      )}
      <section className="panel">
        {[
          ["Alex van Dijk", "Owner · Administrator", "AD"],
          ["Sophie Visser", "Sales executive", "SV"],
          ["Mark Jansen", "Sales executive", "MJ"],
        ].map(([name, role, initials]) => (
          <div className="team-row" key={name}>
            <span className="avatar">{initials}</span>
            <div>
              <b>{name}</b>
              <small>{role}</small>
            </div>
            <Badge tone="success">Active</Badge>
          </div>
        ))}
      </section>
    </>
  );
  const settings = () => (
    <>
      {title(
        "Settings",
        "Manage dealership preferences and account configuration.",
      )}
      <div className="two-col">
        <section className="panel">
          <h3>Dealership details</h3>
          <label>
            Business name
            <input value={dealer} onChange={(e) => setDealer(e.target.value)} />
          </label>
          <label>
            Business email
            <input defaultValue="hello@vandijkautomotive.nl" />
          </label>
          <label>
            Time zone
            <select defaultValue="Europe/Amsterdam">
              <option>Europe/Amsterdam</option>
              <option>Europe/Brussels</option>
            </select>
          </label>
          <button
            className="btn btn-primary"
            onClick={() => notify("Demo dealership settings updated.")}
          >
            Save changes
          </button>
        </section>
        <section className="panel">
          <h3>Security & permissions</h3>
          <div className="setting-row">
            <div>
              <b>Account role</b>
              <p>Dealership administrator</p>
            </div>
            <Badge>Admin</Badge>
          </div>
          <div className="setting-row">
            <div>
              <b>Tenant data isolation</b>
              <p>Backend enforcement required before production</p>
            </div>
            <ShieldCheck size={19} />
          </div>
          <div className="setting-row">
            <div>
              <b>Human approval for offers</b>
              <p>Recommended for all commercial commitments</p>
            </div>
            <Badge tone="success">On</Badge>
          </div>
          <button
            className="btn btn-outline"
            onClick={() => setScreen("onboard")}
          >
            Restart onboarding demo
          </button>
        </section>
      </div>
    </>
  );
  const content = {
    Overview: overview,
    Conversations: conversations,
    Leads: leadsPage,
    Appointments: appointmentsPage,
    Inventory: inventory,
    Offers: offersPage,
    "AI Agent": agentPage,
    Analytics: analytics,
    Integrations: integrations,
    Team: team,
    Settings: settings,
  };
  if (screen === "login")
    return (
      <div className="login-screen">
        <div className="login-left">
          <div className="login-brand">
            <Logo light />
          </div>
          <div className="login-hero">
            <div className="hero-eyebrow">
              <Sparkles size={15} /> THE AI SALES COMMAND CENTER
            </div>
            <h1>
              Every inquiry.
              <br />A real opportunity.
            </h1>
            <p>
              Your always-on AI sales assistant that turns conversations into
              qualified leads, showroom visits, and more sales.
            </p>
            <div className="hero-stats">
              <div>
                <strong>24/7</strong>
                <span>Lead response</span>
              </div>
              <div>
                <strong>One</strong>
                <span>Unified inbox</span>
              </div>
              <div>
                <strong>AI</strong>
                <span>Sales intelligence</span>
              </div>
            </div>
          </div>
          <div className="hero-bottom">
            Designed for modern automotive dealerships.
          </div>
        </div>
        <div className="login-right">
          <div className="login-form">
            <div className="mobile-logo">
              <Logo />
            </div>
            <span className="eyebrow">WELCOME BACK</span>
            <h2>Sign in to Autologx</h2>
            <p>Manage your dealership's AI-powered sales pipeline.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                enter();
              }}
            >
              <label>
                Email address
                <div className="input-icon">
                  <Mail size={18} />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </label>
              <label>
                Password
                <div className="input-icon">
                  <LockKeyhole size={18} />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
              <div className="form-between">
                <label className="check">
                  <input type="checkbox" defaultChecked /> Remember me
                </label>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    notify(
                      "Password recovery requires an authentication backend.",
                    )
                  }
                >
                  Forgot password?
                </button>
              </div>
              <button type="submit" className="btn btn-primary full big">
                Sign in to dashboard <ArrowRight size={17} />
              </button>
            </form>
            <div className="divider-text">New to Autologx?</div>
            <button
              className="btn btn-outline full big"
              onClick={() => setScreen("onboard")}
            >
              Set up your dealership
            </button>
            <p className="demo-note">
              <ShieldCheck size={16} /> Demo mode: any email and password will
              sign in. No authentication backend is connected.
            </p>
          </div>
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  if (screen === "onboard")
    return (
      <div className="onboarding">
        <header className="onboard-header">
          <Logo />
          <span>
            Dealership setup <Badge>Demo</Badge>
          </span>
          <button
            className="btn btn-outline"
            onClick={() => setScreen("login")}
          >
            Exit setup <X size={16} />
          </button>
        </header>
        <div className="onboard-body">
          <div className="onboard-intro">
            <span className="eyebrow">GETTING STARTED</span>
            <h1>Let's get your dealership ready.</h1>
            <p>
              Configure your AI sales assistant in a few guided steps. You can
              update everything later.
            </p>
          </div>
          <div className="steps">
            {setupSteps.map((s, i) => (
              <button
                key={s}
                className={
                  "step " + (i === step ? "current" : i < step ? "done" : "")
                }
                onClick={() => setStep(i)}
              >
                <span>{i < step ? <Check size={15} /> : i + 1}</span>
                <small>{s}</small>
              </button>
            ))}
          </div>
          <div className="onboard-card">
            <div className="onboard-card-top">
              <div className="step-icon">
                {step === 0 ? (
                  <Building2 />
                ) : step === 1 ? (
                  <CarFront />
                ) : step === 2 ? (
                  <MessageSquareText />
                ) : step === 3 ? (
                  <CalendarDays />
                ) : step === 4 ? (
                  <Bot />
                ) : (
                  <CheckCircle2 />
                )}
              </div>
              <span>
                Step {step + 1} of {setupSteps.length}
              </span>
            </div>
            {step === 0 && (
              <>
                <h2>Tell us about your dealership</h2>
                <p>Start with your basic business details.</p>
                <div className="form-grid">
                  <label>
                    Dealership name
                    <input
                      value={dealer}
                      onChange={(e) => setDealer(e.target.value)}
                    />
                  </label>
                  <label>
                    Country
                    <select defaultValue="Netherlands">
                      <option>Netherlands</option>
                      <option>Belgium</option>
                      <option>Germany</option>
                    </select>
                  </label>
                  <label>
                    Business email
                    <input
                      defaultValue="hello@vandijkautomotive.nl"
                      type="email"
                    />
                  </label>
                  <label>
                    Primary language
                    <select>
                      <option>Dutch</option>
                      <option>English</option>
                      <option>German</option>
                      <option>French</option>
                    </select>
                  </label>
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <h2>Connect your vehicle inventory</h2>
                <p>
                  Autologx reads your current stock to answer vehicle questions
                  accurately.
                </p>
                <div className="option-grid">
                  {[
                    "VWE Advertentiemanager",
                    "Mobilox",
                    "AutotelexAds",
                    "CSV / XML feed",
                  ].map((v) => (
                    <button
                      key={v}
                      className="option-card"
                      onClick={() => {
                        connect("inventory");
                        notify(
                          `${v} selected in demo. No provider was contacted.`,
                        );
                      }}
                    >
                      <CarFront size={23} />
                      <b>{v}</b>
                      <small>
                        {connections.inventory
                          ? "Demo selection available"
                          : "Select provider"}
                      </small>
                    </button>
                  ))}
                </div>
                <div className="notice muted-notice">
                  <AlertCircle size={17} /> Real inventory authorization and
                  sync will be configured when your backend is connected.
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h2>Connect your communication channels</h2>
                <p>Choose how Autologx will receive and respond to leads.</p>
                <div className="connect-options">
                  {[
                    [
                      "whatsapp",
                      "WhatsApp Business",
                      "Meta embedded signup",
                      MessageSquareText,
                    ],
                    [
                      "email",
                      "Email inbox",
                      "Google Workspace, Microsoft 365 or IMAP",
                      Mail,
                    ],
                  ].map(([k, n, desc, I]) => (
                    <div className="connect-option" key={k}>
                      <span className="integration-icon">
                        <I />
                      </span>
                      <div>
                        <b>{n}</b>
                        <small>{desc}</small>
                      </div>
                      <button
                        className="btn btn-outline"
                        onClick={() => connect(k)}
                      >
                        {connections[k] ? "Demo selected" : "Select demo"}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <h2>Connect a sales calendar</h2>
                <p>
                  Allow the agent to offer appointments using verified
                  availability.
                </p>
                <div className="option-grid">
                  {["Google Calendar", "Microsoft 365 Outlook"].map((v) => (
                    <button
                      className="option-card"
                      key={v}
                      onClick={() => connect("calendar")}
                    >
                      <CalendarDays size={23} />
                      <b>{v}</b>
                      <small>
                        {connections.calendar
                          ? "Demo selected"
                          : "Select calendar"}
                      </small>
                    </button>
                  ))}
                </div>
                <label>
                  Default appointment duration
                  <select>
                    <option>30 minutes</option>
                    <option>45 minutes</option>
                    <option>60 minutes</option>
                  </select>
                </label>
              </>
            )}
            {step === 4 && (
              <>
                <h2>Configure your AI sales agent</h2>
                <p>
                  Set the tone and the information needed to qualify a buyer.
                </p>
                <label>
                  Agent communication style
                  <select>
                    <option>Professional and approachable</option>
                    <option>Friendly and conversational</option>
                    <option>Formal and concise</option>
                  </select>
                </label>
                <label>
                  Lead handoff threshold
                  <select>
                    <option>80 — Highly qualified</option>
                    <option>70 — Qualified</option>
                    <option>60 — Broad handoff</option>
                  </select>
                </label>
                <div className="checkline">
                  <CheckCircle2 size={17} /> Require salesperson approval before
                  sending commercial offers
                </div>
              </>
            )}
            {step === 5 && (
              <div className="launch">
                <div className="launch-icon">
                  <Check size={35} />
                </div>
                <h2>You're ready to explore Autologx</h2>
                <p>
                  Your demo workspace is ready with realistic sample data.
                  Integrations are simulated until a backend is connected.
                </p>
                <div className="launch-list">
                  {[
                    ["Dealership", dealer],
                    [
                      "Inventory",
                      connections.inventory
                        ? "Selected (demo)"
                        : "Not connected",
                    ],
                    [
                      "WhatsApp",
                      connections.whatsapp
                        ? "Selected (demo)"
                        : "Not connected",
                    ],
                    [
                      "Email",
                      connections.email ? "Selected (demo)" : "Not connected",
                    ],
                    [
                      "Calendar",
                      connections.calendar
                        ? "Selected (demo)"
                        : "Not connected",
                    ],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <span>{k}</span>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="onboard-footer">
              <button
                className="btn btn-outline"
                onClick={() =>
                  step === 0 ? setScreen("login") : setStep(step - 1)
                }
              >
                <ChevronLeft size={16} />
                {step === 0 ? "Back to login" : "Previous"}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => (step === 5 ? enter() : setStep(step + 1))}
              >
                {step === 5 ? "Open dashboard" : "Continue"}{" "}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (mobileNav ? "show" : "")}>
        <div className="sidebar-brand">
          <Logo light />
          <button className="mobile-close" onClick={() => setMobileNav(false)}>
            <X />
          </button>
        </div>
        <div className="workspace">
          <div className="workspace-icon">VD</div>
          <div>
            <b>{dealer}</b>
            <small>Dealer workspace</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav>
          {nav.map(([n, I]) => (
            <button
              key={n}
              className={"nav-item " + (page === n ? "selected" : "")}
              aria-current={page === n ? "page" : undefined}
              onClick={() => {
                setPage(n);
                setSearch("");
                setMobileNav(false);
              }}
            >
              <I size={19} />
              {n}
              {n === "Conversations" && (
                <span
                  className="nav-count"
                  title={`${unreadCount} unread conversations`}
                  aria-label={`${unreadCount} unread conversations`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="agent-mini">
            <div className="agent-mini-top">
              <Bot size={18} /> AI Sales Agent{" "}
              <span className={agentOn ? "status-dot" : "status-dot paused"} />
            </div>
            <small>{agentOn ? "Online · Handling inquiries" : "Paused"}</small>
          </div>
          <button
            className="nav-item"
            onClick={() => {
              setScreen("login");
              setMobileNav(false);
            }}
          >
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button
            className="icon-btn hamburger"
            onClick={() => setMobileNav(true)}
          >
            <Menu size={22} />
          </button>
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} /> <b>{page}</b>
          </div>
          <div className="top-actions">
            <span className="demo-pill">
              <i /> Demo workspace
            </span>
            <button
              className="icon-btn"
              onClick={() => notify("You are all caught up in this demo.")}
            >
              <Bell size={20} />
              <span className="notification-dot" />
            </button>
            <button className="user-button" onClick={() => setPage("Settings")}>
              <span className="avatar small-avatar">AD</span>
              <span>
                Alex <ChevronDown size={14} />
              </span>
            </button>
          </div>
        </header>
        <main className="main-content" key={page}>
          {content[page]()}
        </main>
        <footer className="footer">
          © 2026 Autologx · AI Sales Automation{" "}
          <span>Interactive frontend prototype · No real customer data</span>
        </footer>
      </div>
      {mobileNav && (
        <div className="overlay" onClick={() => setMobileNav(false)} />
      )}{" "}
      {toast && (
        <div className="toast">
          <CheckCircle2 size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
