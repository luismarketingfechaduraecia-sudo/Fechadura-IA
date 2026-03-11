import React, { useState, useEffect, useRef } from "react";

// IA via Anthropic Claude (funciona no StackBlitz sem CORS)
const SUPABASE_URL = "https://cnhfrkhoziodizhxryit.supabase.co";
const SUPABASE_KEY = "sb_publishable_tDSCx8n0GmncTmZvJLvsdQ_CxqUFr-B";

// ============================================================
// 🔐 AUTENTICAÇÃO SUPABASE
const auth = {
  signIn: async (email, password) => {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { "apikey": SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) return { data: null, error: data };
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: e.message } };
    }
  },
  signOut: async (token) => {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: "POST",
        headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}` },
      });
    } catch {}
  },
  getPerfil: async (token, userId) => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/perfis?select=*&id=eq.${userId}`, {
        headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data[0];
      return { nome: "Luis", email: "", papel: "gerente" };
    } catch {
      return { nome: "Luis", email: "", papel: "gerente" };
    }
  },
};
// ============================================================

// db recebe o token JWT do usuário para autenticação correta
const db = (token) => ({
  from: (table) => ({
    select: async (cols = "*", filters = "") => {
      const url = `${SUPABASE_URL}/rest/v1/${table}?select=${cols}${filters}&order=criado_em.desc`;
      const res = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token || SUPABASE_KEY}` } });
      const data = await res.json();
      return { data: Array.isArray(data) ? data : [], error: res.ok ? null : data };
    },
    insert: async (row) => {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token || SUPABASE_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(row),
      });
      const data = await res.json();
      return { data, error: res.ok ? null : data };
    },
    patch: async (row, filtro) => {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filtro}`, {
        method: "PATCH",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token || SUPABASE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify(row),
      });
      return { error: res.ok ? null : await res.json() };
    },
    delete: async (filtro) => {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filtro}`, {
        method: "DELETE",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token || SUPABASE_KEY}` },
      });
      return { error: res.ok ? null : await res.json() };
    },
  }),
});

const SYSTEM_PROMPT = `Você é um consultor comercial especialista da Fechadura&Cia, empresa brasileira com 33 anos de mercado especializada em fechaduras, puxadores, ferragens, soluções de segurança e manutenção predial. Atua no interior de SP: Campinas, Limeira, Mogi Guaçu, Rio Claro, Indaiatuba, Vinhedo, Itu e região. Ajude o time comercial com estratégias B2B, roteiros de reunião, argumentos de venda e abordagens por segmento. Responda em português, de forma direta e comercialmente focada.`;

const leadsDemo = []; // Removido — usando apenas Supabase

const cities = ["Todas", "Campinas", "Limeira", "Mogi Guaçu", "Rio Claro", "Indaiatuba", "Vinhedo", "Itu", "Esp. Santo do Pinhal"];
const segments = ["Todos", "Construção Civil", "Indústria", "Condomínio", "Engenharia", "Manutenção"];
const etapas = ["Prospecção", "Qualificação", "Proposta", "Negociação", "Fechado"];
const etapaColors = { "Prospecção": "#4d5f8a", "Qualificação": "#01329e", "Proposta": "#f59e0b", "Negociação": "#f97316", "Fechado": "#10b981" };

const DEFAULT_METRICS = [
  { id: "roi", label: "ROI Prospecção", value: "340%", color: "#10b981", icon: "📈", visible: true, editavel: true },
  { id: "cac", label: "CAC", value: "R$ 184", color: "#01329e", icon: "💳", visible: true, editavel: true },
  { id: "conversao", label: "Taxa de Conversão", value: "18,4%", color: "#8b5cf6", icon: "🎯", visible: true, editavel: true },
  { id: "cpl", label: "Custo por Lead", value: "R$ 33", color: "#f59e0b", icon: "💰", visible: true, editavel: true },
  { id: "ticket", label: "Ticket Médio B2B", value: "R$ 4.820", color: "#f97316", icon: "🏷️", visible: true, editavel: true },
  { id: "reunioes", label: "Reuniões/Mês", value: "12", color: "#10b981", icon: "📅", visible: true, editavel: true },
  { id: "faturamento", label: "Faturamento Gerado", value: "R$ 142.400", color: "#01329e", icon: "💵", visible: false, editavel: true },
  { id: "roas", label: "ROAS", value: "4,2x", color: "#8b5cf6", icon: "📊", visible: false, editavel: true },
];

const scoreColor = (s) => s >= 85 ? "#10b981" : s >= 70 ? "#f59e0b" : "#ef4444";
const statusBadge = (s) => ({ quente: { bg: "rgba(239,68,68,0.12)", color: "#ef4444", label: "🔥 Quente" }, morno: { bg: "rgba(245,158,11,0.12)", color: "#f59e0b", label: "⚡ Morno" }, frio: { bg: "rgba(1,50,158,0.12)", color: "#01329e", label: "❄️ Frio" } }[s] || { bg: "rgba(1,50,158,0.12)", color: "#01329e", label: "❄️ Frio" });
const tipoAtividade = { ligacao: { icon: "📞", label: "Ligação", color: "#01329e" }, email: { icon: "✉️", label: "E-mail", color: "#8b5cf6" }, whatsapp: { icon: "💬", label: "WhatsApp", color: "#10b981" }, visita: { icon: "🤝", label: "Visita", color: "#f97316" }, reuniao: { icon: "📅", label: "Reunião", color: "#f59e0b" } };

const emptyLead = { nome: "", segmento: "Construção Civil", cidade: "Campinas", telefone: "", email: "", cnpj: "", score: 70, status: "morno", potencial: "Médio", etapa_crm: "Prospecção", observacoes: "", responsavel: "" };

// ============================================================
// Cores do tema
const themes = {
  light: {
    bg: "#f0f4fb",
    sidebar: "#ffffff",
    sidebarBorder: "#e2e8f4",
    card: "#ffffff",
    cardBorder: "#e2e8f4",
    header: "#ffffff",
    headerBorder: "#e2e8f4",
    text: "#0f172a",
    textMuted: "#64748b",
    textSub: "#94a3b8",
    navActive: "linear-gradient(135deg,#01329e,#0144cc)",
    navActiveBorder: "#01329e",
    navActiveText: "#ffffff",
    navHover: "#f0f4fb",
    navText: "#64748b",
    input: "#f8fafc",
    inputBorder: "#cbd5e1",
    inputText: "#0f172a",
    inputFocus: "#01329e",
    modal: "#ffffff",
    modalBorder: "#e2e8f4",
    modalShadow: "0 20px 60px rgba(1,50,158,0.15)",
    row: "#ffffff",
    rowHover: "#f0f4fb",
    rowBorder: "#e2e8f4",
    btnGhost: "#f0f4fb",
    btnGhostBorder: "#cbd5e1",
    btnGhostText: "#475569",
    btnGhostHover: "#e2e8f4",
    badge: "#f0f4fb",
    toggle: "#cbd5e1",
    metricCard: "linear-gradient(135deg,#ffffff,#f8fafc)",
    chatUser: "linear-gradient(135deg,#01329e,#0144cc)",
    chatAssistant: "#f8fafc",
    chatAssistantBorder: "#e2e8f4",
    chatAssistantText: "#0f172a",
    scrollbar: "#cbd5e1",
    scrollbarTrack: "#f0f4fb",
    accent: "#01329e",
    danger: "#ef4444",
    dangerBg: "rgba(239,68,68,0.08)",
    dangerBorder: "rgba(239,68,68,0.2)",
    editBg: "rgba(1,50,158,0.08)",
    editBorder: "rgba(1,50,158,0.2)",
    editText: "#01329e",
    toastSuccess: "rgba(16,185,129,0.1)",
    toastSuccessBorder: "rgba(16,185,129,0.3)",
    toastError: "rgba(239,68,68,0.1)",
    toastErrorBorder: "rgba(239,68,68,0.3)",
    subtleBlock: "#f8fafc",
    subtleBlockBorder: "#e2e8f4",
    chipDefault: "#f0f4fb",
    pillBg: "#e8eef8",
    pillText: "#01329e",
  },
  dark: {
    bg: "#070b14",
    sidebar: "#070b14",
    sidebarBorder: "#1a2540",
    card: "#0d1424",
    cardBorder: "#1a2540",
    header: "#070b14",
    headerBorder: "#1a2540",
    text: "#e8eaf0",
    textMuted: "#4d5f8a",
    textSub: "#6b7a9e",
    navActive: "linear-gradient(135deg,#1a2540,#0f1a2e)",
    navActiveBorder: "#2a3a60",
    navActiveText: "#ffffff",
    navHover: "#131b2e",
    navText: "#6b7a9e",
    input: "#0d1424",
    inputBorder: "#1a2540",
    inputText: "#e8eaf0",
    inputFocus: "#2563eb",
    modal: "#0d1424",
    modalBorder: "#1a2540",
    modalShadow: "0 0 40px rgba(37,99,235,0.13)",
    row: "transparent",
    rowHover: "#131b2e",
    rowBorder: "#1a2540",
    btnGhost: "none",
    btnGhostBorder: "#1a2540",
    btnGhostText: "#6b7a9e",
    btnGhostHover: "#131b2e",
    badge: "#131b2e",
    toggle: "#1a2540",
    metricCard: "linear-gradient(135deg,#0d1424,#111828)",
    chatUser: "linear-gradient(135deg,#2563eb,#1d4ed8)",
    chatAssistant: "#131b2e",
    chatAssistantBorder: "#1a2540",
    chatAssistantText: "#e8eaf0",
    scrollbar: "#2a3150",
    scrollbarTrack: "#0d1220",
    accent: "#2563eb",
    danger: "#ff4d4d",
    dangerBg: "rgba(255,77,77,0.13)",
    dangerBorder: "rgba(255,77,77,0.27)",
    editBg: "rgba(37,99,235,0.13)",
    editBorder: "rgba(37,99,235,0.27)",
    editText: "#60a5fa",
    toastSuccess: "rgba(0,214,143,0.13)",
    toastSuccessBorder: "rgba(0,214,143,0.27)",
    toastError: "rgba(255,77,77,0.13)",
    toastErrorBorder: "rgba(255,77,77,0.27)",
    subtleBlock: "#131b2e",
    subtleBlockBorder: "#1a2540",
    chipDefault: "#131b2e",
    pillBg: "rgba(37,99,235,0.15)",
    pillText: "#60a5fa",
  }
};

// ============================================================
// 🔐 TELA DE LOGIN
function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    if (!email || !password) { setError("Preencha email e senha."); return; }
    setLoading(true);
    setError("");
    const { data, error: err } = await auth.signIn(email, password);
    if (err || !data || !data.access_token) {
      setError(err?.message || data?.error_description || "Email ou senha incorretos. Verifique suas credenciais.");
      setLoading(false);
      return;
    }
    const perfil = await auth.getPerfil(data.access_token, data.user?.id);
    onLogin({ token: data.access_token, user: data.user, perfil: perfil || { nome: "Luis", email: email, papel: "gerente" } });
    setLoading(false);
  };

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", background: "linear-gradient(135deg, #e8eef8 0%, #f4f7fd 100%)", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap'); * { box-sizing: border-box; margin: 0; padding: 0; }`}</style>
      <div style={{ width: 420, background: "#ffffff", border: "1px solid #e2e8f4", borderRadius: 24, padding: 48, boxShadow: "0 20px 60px rgba(1,50,158,0.12)" }}>
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{ width: 56, height: 56, background: "linear-gradient(135deg,#01329e,#0144cc)", borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, margin: "0 auto 16px" }}>🔐</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>Fechadura&Cia</div>
          <div style={{ fontSize: 14, color: "#64748b" }}>Plataforma Comercial B2B</div>
        </div>

        {error && <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, padding: "12px 16px", fontSize: 13, color: "#ef4444", marginBottom: 20, textAlign: "center" }}>{error}</div>}

        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, color: "#64748b", marginBottom: 6, fontWeight: 600, letterSpacing: "0.05em" }}>EMAIL</div>
          <input
            style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, color: "#0f172a", padding: "12px 16px", fontFamily: "inherit", fontSize: 14, outline: "none", width: "100%", transition: "border 0.2s" }}
            placeholder="seu@email.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleLogin()}
            type="email"
          />
        </div>

        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, color: "#64748b", marginBottom: 6, fontWeight: 600, letterSpacing: "0.05em" }}>SENHA</div>
          <input
            style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, color: "#0f172a", padding: "12px 16px", fontFamily: "inherit", fontSize: 14, outline: "none", width: "100%", transition: "border 0.2s" }}
            placeholder="••••••••"
            value={password}
            onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleLogin()}
            type="password"
          />
        </div>

        <button
          onClick={handleLogin}
          disabled={loading}
          style={{ width: "100%", background: "linear-gradient(135deg,#01329e,#0144cc)", color: "#fff", border: "none", padding: "14px", borderRadius: 12, cursor: loading ? "not-allowed" : "pointer", fontSize: 15, fontWeight: 700, fontFamily: "inherit", opacity: loading ? 0.7 : 1, transition: "all 0.2s" }}
        >
          {loading ? "Entrando..." : "Entrar →"}
        </button>

        <div style={{ textAlign: "center", marginTop: 24, fontSize: 12, color: "#94a3b8" }}>
          Fechadura&Cia · Sistema Interno · v3.0
        </div>
      </div>
    </div>
  );
}

// ============================================================
// LeadForm fora do App para evitar recriação a cada render (bug de foco)
const LeadForm = ({ data, setData, onSave, onCancel, title, saving, T, darkMode, cities, segments: segs, etapas, scoreColor }) => (
  <div className="overlay">
    <div className="modal">
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>{title}</div>
        <button onClick={onCancel} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 22 }}>×</button>
      </div>
      {[["Nome da Empresa *", "nome", "text", "Construtora ABC"], ["Telefone", "telefone", "text", "(19) 99999-9999"], ["Email", "email", "email", "contato@empresa.com"], ["CNPJ", "cnpj", "text", "00.000.000/0001-00", true]].map(([label, key, type, ph, isCnpj]) => (
        <div key={key} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600, letterSpacing: "0.04em" }}>{label}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input type={type} className="input" placeholder={ph} value={data[key] || ""} onChange={e => setData(p => ({ ...p, [key]: e.target.value }))} />
            {isCnpj && <button type="button" className="btn-ghost" style={{ whiteSpace: "nowrap", fontSize: 12 }} onClick={async () => {
              const cnpj = (data.cnpj || "").replace(/\D/g,"");
              if (cnpj.length !== 14) { alert("CNPJ deve ter 14 dígitos"); return; }
              try {
                const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
                const d = await r.json();
                if (d.razao_social) setData(p => ({ ...p, nome: d.razao_social, cidade: d.municipio || p.cidade, email: d.email || p.email, telefone: d.ddd_telefone_1 ? `(${d.ddd_telefone_1.slice(0,2)}) ${d.ddd_telefone_1.slice(2)}` : p.telefone }));
              } catch { alert("CNPJ não encontrado"); }
            }}>🔍 Buscar</button>}
          </div>
        </div>
      ))}
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600, letterSpacing: "0.04em" }}>👤 RESPONSÁVEL PELO LEAD</div>
        <input type="text" className="input" placeholder="Nome do responsável (ex: Luis, Ana...)" value={data.responsavel || ""} onChange={e => setData(p => ({ ...p, responsavel: e.target.value }))} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
        {[["Segmento", "segmento", ["Construção Civil", "Indústria", "Condomínio", "Engenharia", "Manutenção"]], ["Cidade", "cidade", cities.filter(c => c !== "Todas")], ["Status", "status", ["frio", "morno", "quente"]], ["Potencial", "potencial", ["Baixo", "Médio", "Alto"]], ["Etapa CRM", "etapa_crm", etapas]].map(([label, key, opts]) => (
          <div key={key}>
            <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>{label}</div>
            <select className="input" value={data[key] || ""} onChange={e => setData(p => ({ ...p, [key]: e.target.value }))}>{opts.map(o => <option key={o}>{o}</option>)}</select>
          </div>
        ))}
      </div>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Lead Score: <span style={{ color: scoreColor(data.score) }}>{data.score}</span></div>
        <input type="range" min="0" max="100" value={data.score || 70} onChange={e => setData(p => ({ ...p, score: parseInt(e.target.value) }))} style={{ width: "100%", accentColor: "#01329e" }} />
      </div>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Observações</div>
        <textarea className="input" rows={2} placeholder="Notas sobre o lead..." value={data.observacoes || ""} onChange={e => setData(p => ({ ...p, observacoes: e.target.value }))} style={{ resize: "vertical" }} />
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <button className="btn" style={{ flex: 1 }} onClick={onSave} disabled={saving}>{saving ? "Salvando..." : "💾 Salvar"}</button>
        <button className="btn-ghost" style={{ flex: 1 }} onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  </div>
);

// ============================================================
// Helpers de persistência local
const ls = {
  get: (key, fallback = null) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set: (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} },
  del: (key) => { try { localStorage.removeItem(key); } catch {} },
};

export default function App() {
  const [session, setSession] = useState(() => ls.get("fc_session", null));
  const [tab, setTab] = useState("dashboard");
  const [leads, setLeads] = useState([]);
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [selectedLead, setSelectedLead] = useState(null);
  const [leadTab, setLeadTab] = useState("info");
  const [cityFilter, setCityFilter] = useState("Todas");
  const [segFilter, setSegFilter] = useState("Todos");
  const [respFilter, setRespFilter] = useState("Todos");
  const [search, setSearch] = useState("");
  const [darkMode, setDarkMode] = useState(() => ls.get("fc_darkmode", false));

  // Modals
  const [showAddLead, setShowAddLead] = useState(false);
  const [showEditLead, setShowEditLead] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showAddAtividade, setShowAddAtividade] = useState(false);
  const [showAddReuniao, setShowAddReuniao] = useState(false);
  const [showCustomizeDash, setShowCustomizeDash] = useState(false);
  const [showEditMetric, setShowEditMetric] = useState(false);
  const [editingMetric, setEditingMetric] = useState(null);

  // Data
  const [atividades, setAtividades] = useState([]);
  const [reunioes, setReunioes] = useState([]);
  const [todasReunioes, setTodasReunioes] = useState([]);
  const [metrics, setMetrics] = useState(() => ls.get("fc_metrics", DEFAULT_METRICS));

  // Forms
  const [newLead, setNewLead] = useState(emptyLead);
  const [editLead, setEditLead] = useState(null);
  const [newAtiv, setNewAtiv] = useState({ tipo: "ligacao", descricao: "", data_hora: new Date().toISOString().slice(0, 16) });
  const [newReuniao, setNewReuniao] = useState({ titulo: "", data_hora: "", tipo: "presencial", notas: "" });
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState("lista"); // "lista" | "kanban"
  const [showRelatorio, setShowRelatorio] = useState(false);
  const [metaVendedor, setMetaVendedor] = useState(() => ls.get("fc_metas", {}));
  const [showMetas, setShowMetas] = useState(false);
  const [editMeta, setEditMeta] = useState({});
  const [toast, setToast] = useState(null);

  // Chat
  const [chat, setChat] = useState([{ role: "assistant", text: "Olá! Sou seu consultor comercial IA da Fechadura&Cia. Como posso ajudar a fechar mais negócios hoje?" }]);
  const [chatInput, setChatInput] = useState("");
  const [typing, setTyping] = useState(false);
  const chatEndRef = useRef(null);

  const isGerente = session?.perfil?.papel === "gerente";
  const T = darkMode ? themes.dark : themes.light;

  // Persistência automática
  useEffect(() => { if (session) ls.set("fc_session", session); else ls.del("fc_session"); }, [session]);
  useEffect(() => { ls.set("fc_darkmode", darkMode); }, [darkMode]);
  useEffect(() => { ls.set("fc_metrics", metrics); }, [metrics]);

  useEffect(() => {
    if (session) {
      loadLeads();
      loadTodasReunioes();
      // Sincroniza leads compartilhados a cada 30 segundos
      const interval = setInterval(() => { loadLeads(); loadTodasReunioes(); }, 30000);
      return () => clearInterval(interval);
    }
  }, [session]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chat, typing]);
  useEffect(() => { if (selectedLead) { loadAtividades(selectedLead.id); loadReunioes(selectedLead.id); } }, [selectedLead]);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadLeads = async (token) => {
    setLoadingLeads(true);
    const tok = token || session?.token;
    try {
      const { data, error } = await db(tok).from("leads").select("*");
      if (!error && Array.isArray(data)) {
        setLeads(data); // Sempre usa o banco — nunca fallback fictício
      } else {
        console.warn("Supabase erro:", error);
        setLeads([]);
      }
    } catch (e) {
      console.warn("Erro ao carregar leads:", e);
      setLeads([]);
    }
    setLoadingLeads(false);
  };

  const loadAtividades = async (id) => {
    const { data } = await db(session?.token).from("atividades").select("*", `&lead_id=eq.${id}`);
    setAtividades(data);
  };

  const loadReunioes = async (id) => {
    const { data } = await db(session?.token).from("reunioes").select("*", `&lead_id=eq.${id}`);
    setReunioes(data);
  };

  const loadTodasReunioes = async () => {
    const { data } = await db(session?.token).from("reunioes").select("*");
    setTodasReunioes(data);
  };

  // CRUD Leads
  const saveLead = async () => {
    if (!newLead.nome.trim()) return;
    setSaving(true);
    // Não envia id — o Supabase gera UUID automaticamente
    const { criado_em, id, _local, _isDemo, ...leadData } = newLead;
    const { error } = await db(session?.token).from("leads").insert(leadData);
    if (error) {
      showToast("Erro ao salvar lead. Verifique a conexão.", "error");
    } else {
      await loadLeads();
      showToast("Lead criado com sucesso!");
    }
    setShowAddLead(false);
    setNewLead(emptyLead);
    setSaving(false);
  };

  const saveEditLead = async () => {
    if (!editLead?.nome.trim()) return;
    setSaving(true);
    const { id, criado_em, _local, _isDemo, ...fields } = editLead;
    const { error } = await db(session?.token).from("leads").patch(fields, `id=eq.${id}`);
    if (error) {
      showToast("Erro ao atualizar lead. Verifique a conexão.", "error");
    } else {
      await loadLeads();
      showToast("Lead atualizado com sucesso!");
    }
    setSelectedLead({ ...editLead });
    setShowEditLead(false);
    setSaving(false);
  };

  const deleteLead = async () => {
    if (!selectedLead) return;
    setSaving(true);
    await db(session?.token).from("leads").delete(`id=eq.${selectedLead.id}`);
    await loadLeads();
    setSelectedLead(null);
    setShowDeleteConfirm(false);
    showToast("Lead removido.", "error");
    setSaving(false);
  };

  const moverEtapa = async (lead, etapa) => {
    await db(session?.token).from("leads").patch({ etapa_crm: etapa }, `id=eq.${lead.id}`);
    await loadLeads();
    if (selectedLead?.id === lead.id) setSelectedLead({ ...lead, etapa_crm: etapa });
  };

  const saveAtividade = async () => {
    if (!newAtiv.descricao.trim() || !selectedLead) return;
    setSaving(true);
    await db(session?.token).from("atividades").insert({ ...newAtiv, lead_id: selectedLead.id });
    await loadAtividades(selectedLead.id);
    setShowAddAtividade(false);
    setNewAtiv({ tipo: "ligacao", descricao: "", data_hora: new Date().toISOString().slice(0, 16) });
    showToast("Atividade registrada!");
    setSaving(false);
  };

  const saveReuniao = async () => {
    if (!newReuniao.titulo.trim() || !newReuniao.data_hora || !selectedLead) return;
    setSaving(true);
    await db(session?.token).from("reunioes").insert({ ...newReuniao, lead_id: selectedLead.id, status: "agendada" });
    await loadReunioes(selectedLead.id);
    await loadTodasReunioes();
    setShowAddReuniao(false);
    setNewReuniao({ titulo: "", data_hora: "", tipo: "presencial", notas: "" });
    showToast("Reunião agendada!");
    setSaving(false);
  };

  // Metrics
  const toggleMetricVisibility = (id) => {
    setMetrics(prev => prev.map(m => m.id === id ? { ...m, visible: !m.visible } : m));
  };

  const saveMetricValue = () => {
    setMetrics(prev => prev.map(m => m.id === editingMetric.id ? { ...m, ...editingMetric } : m));
    setShowEditMetric(false);
    showToast("Métrica atualizada!");
  };

  const callAI = async (messages) => {
    const history = messages.map(m => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.text
    }));
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: history
      })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err?.error?.message || "Erro na API");
    }
    const d = await res.json();
    return d.content?.[0]?.text || "Sem resposta.";
  };

  const sendChat = async (text) => {
    const msg = text || chatInput;
    if (!msg.trim() || typing) return;
    setChatInput("");
    const updated = [...chat, { role: "user", text: msg }];
    setChat(updated);
    setTyping(true);
    try {
      const reply = await callAI(updated);
      setChat(prev => [...prev, { role: "assistant", text: reply }]);
    } catch (err) {
      const msg = err?.message || "";
      let texto = "⚠️ Erro ao conectar com a IA.";
      if (msg.includes("API_KEY") || msg.includes("API key") || msg.includes("auth")) texto = "⚠️ Chave da API inválida.";
      else if (msg.includes("QUOTA") || msg.includes("quota") || msg.includes("limit")) texto = "⚠️ Limite da API atingido. Tente novamente em instantes.";
      else if (msg) texto = `⚠️ Erro: ${msg}`;
      setChat(prev => [...prev, { role: "assistant", text: texto }]);
    }
    setTyping(false);
  };

  // Lista de responsáveis únicos para o filtro
  const responsaveis = ["Todos", ...Array.from(new Set(leads.map(l => l.responsavel).filter(Boolean)))];

  const filteredLeads = leads.filter(l => {
    const city = cityFilter === "Todas" || l.cidade === cityFilter;
    const seg = segFilter === "Todos" || l.segmento === segFilter;
    const resp = respFilter === "Todos" || l.responsavel === respFilter;
    const q = !search || l.nome?.toLowerCase().includes(search.toLowerCase()) || l.cidade?.toLowerCase().includes(search.toLowerCase());
    return city && seg && resp && q;
  });

  const hoje = new Date().toDateString();
  const reunioesHoje = todasReunioes.filter(r => r.data_hora && new Date(r.data_hora).toDateString() === hoje);
  const reunioesSemana = todasReunioes.filter(r => { if (!r.data_hora) return false; const diff = (new Date(r.data_hora) - new Date()) / 86400000; return diff >= 0 && diff <= 7; });
  const visibleMetrics = metrics.filter(m => m.visible);

  const formatDate = (iso) => { if (!iso) return "—"; const d = new Date(iso); return d.toLocaleDateString("pt-BR") + " " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); };

  const exportCSV = () => {
    const headers = ["Nome","Segmento","Cidade","Score","Status","Etapa","Responsável","Telefone","Email","CNPJ"];
    const rows = filteredLeads.map(l => [l.nome,l.segmento,l.cidade,l.score,l.status,l.etapa_crm,l.responsavel||"",l.telefone||"",l.email||"",l.cnpj||""]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "leads_fechadura.csv"; a.click();
    URL.revokeObjectURL(url);
    showToast("CSV exportado com sucesso!");
  };

  const leadsEsquecidos = leads.filter(l => {
    if (!l.criado_em) return false;
    const diasSemAtividade = (new Date() - new Date(l.criado_em)) / 86400000;
    return diasSemAtividade > 14 && l.etapa_crm !== "Fechado";
  });

  const metricasRelatorio = {
    totalLeads: leads.length,
    quentes: leads.filter(l => l.status === "quente").length,
    mornos: leads.filter(l => l.status === "morno").length,
    frios: leads.filter(l => l.status === "frio").length,
    fechados: leads.filter(l => l.etapa_crm === "Fechado").length,
    taxaConversao: leads.length > 0 ? ((leads.filter(l => l.etapa_crm === "Fechado").length / leads.length) * 100).toFixed(1) : 0,
    scoreMedia: leads.length > 0 ? Math.round(leads.reduce((a, l) => a + (l.score || 0), 0) / leads.length) : 0,
    porResponsavel: leads.reduce((acc, l) => { if (l.responsavel) { acc[l.responsavel] = (acc[l.responsavel] || 0) + 1; } return acc; }, {}),
  };

  if (!session) return <LoginScreen onLogin={setSession} />;

  const leadFormProps = { T, darkMode, cities, segments, etapas, scoreColor, saving };

  // ---- ESTILOS GLOBAIS DINÂMICOS ----
  const globalCSS = `
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    ::-webkit-scrollbar { width: 4px; }
    ::-webkit-scrollbar-track { background: ${T.scrollbarTrack}; }
    ::-webkit-scrollbar-thumb { background: ${T.scrollbar}; border-radius: 4px; }
    .nav { cursor: pointer; padding: 10px 16px; border-radius: 10px; transition: all 0.2s; display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 500; color: ${T.navText}; border: 1px solid transparent; }
    .nav:hover { background: ${T.navHover}; color: ${darkMode ? "#c8d0e8" : "#01329e"}; }
    .nav.active { background: ${T.navActive}; color: ${T.navActiveText}; border-color: ${T.navActiveBorder}; }
    .card { background: ${T.card}; border: 1px solid ${T.cardBorder}; border-radius: 16px; }
    .btn { background: linear-gradient(135deg,#01329e,#0144cc); color: #fff; border: none; padding: 10px 20px; border-radius: 10px; cursor: pointer; font-size: 14px; font-weight: 600; transition: all 0.2s; font-family: inherit; }
    .btn:hover { transform: translateY(-1px); box-shadow: 0 4px 20px rgba(1,50,158,0.28); }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
    .btn-sm { padding: 6px 14px; font-size: 12px; border-radius: 8px; }
    .btn-ghost { background: ${T.btnGhost}; border: 1px solid ${T.btnGhostBorder}; color: ${T.btnGhostText}; border-radius: 8px; padding: 8px 16px; cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 500; transition: all 0.2s; }
    .btn-ghost:hover { background: ${T.btnGhostHover}; color: ${darkMode ? "#c8d0e8" : "#01329e"}; }
    .btn-danger { background: ${T.dangerBg}; border: 1px solid ${T.dangerBorder}; color: ${T.danger}; border-radius: 8px; padding: 6px 14px; cursor: pointer; font-family: inherit; font-size: 12px; font-weight: 600; transition: all 0.2s; }
    .btn-danger:hover { background: rgba(239,68,68,0.18); }
    .btn-edit { background: ${T.editBg}; border: 1px solid ${T.editBorder}; color: ${T.editText}; border-radius: 8px; padding: 6px 14px; cursor: pointer; font-family: inherit; font-size: 12px; font-weight: 600; transition: all 0.2s; }
    .btn-edit:hover { background: rgba(1,50,158,0.15); }
    .input { background: ${T.input}; border: 1px solid ${T.inputBorder}; border-radius: 10px; color: ${T.inputText}; padding: 10px 14px; font-family: inherit; font-size: 14px; outline: none; transition: border 0.2s; width: 100%; }
    .input:focus { border-color: ${T.inputFocus}; box-shadow: 0 0 0 3px ${darkMode ? "rgba(37,99,235,0.1)" : "rgba(1,50,158,0.08)"}; }
    .chip { display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 500; }
    .row { cursor: pointer; border-bottom: 1px solid ${T.rowBorder}; transition: background 0.15s; }
    .row:hover { background: ${T.rowHover}; }
    .ltab { cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 13px; font-weight: 500; color: ${T.textSub}; border: none; background: none; font-family: inherit; transition: all 0.2s; }
    .ltab.active { background: ${darkMode ? "#131b2e" : "#e8eef8"}; color: ${darkMode ? "#fff" : "#01329e"}; border: 1px solid ${darkMode ? "#1a2540" : "#c7d6f0"}; }
    .pulse { animation: pulse 1.4s infinite; } @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.4;transform:scale(0.8)} }
    .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); backdrop-filter: blur(4px); z-index: 200; display: flex; align-items: center; justify-content: center; }
    .modal { background: ${T.modal}; border: 1px solid ${T.modalBorder}; border-radius: 20px; padding: 32px; width: 500px; max-height: 90vh; overflow-y: auto; box-shadow: ${T.modalShadow}; }
    .metric-card { position: relative; background: ${T.metricCard}; border: 1px solid ${T.cardBorder}; border-radius: 16px; padding: 24px; transition: all 0.2s; }
    .metric-card:hover { box-shadow: 0 4px 20px rgba(1,50,158,0.1); transform: translateY(-1px); }
    .metric-card:hover .metric-actions { opacity: 1; }
    .metric-actions { opacity: 0; position: absolute; top: 10px; right: 10px; display: flex; gap: 6px; transition: opacity 0.2s; }
    .toggle-switch { width: 36px; height: 20px; background: ${T.toggle}; border-radius: 10px; position: relative; cursor: pointer; transition: background 0.2s; }
    .toggle-switch.on { background: #01329e; }
    .toggle-knob { width: 14px; height: 14px; background: #fff; border-radius: 50%; position: absolute; top: 3px; left: 3px; transition: left 0.2s; }
    .toggle-switch.on .toggle-knob { left: 19px; }
    select.input option { background: ${T.modal}; color: ${T.inputText}; }
    .theme-toggle { cursor: pointer; width: 38px; height: 38px; border-radius: 10px; border: 1px solid ${T.cardBorder}; background: ${T.card}; display: flex; align-items: center; justify-content: center; font-size: 17px; transition: all 0.2s; }
    .theme-toggle:hover { background: ${T.navHover}; transform: scale(1.05); }
  `;

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", background: T.bg, minHeight: "100vh", color: T.text, transition: "background 0.3s, color 0.3s" }}>
      <style>{globalCSS}</style>

      {/* TOAST */}
      {toast && (
        <div style={{ position: "fixed", top: 24, right: 24, zIndex: 999, background: toast.type === "error" ? T.toastError : T.toastSuccess, border: `1px solid ${toast.type === "error" ? T.toastErrorBorder : T.toastSuccessBorder}`, borderRadius: 12, padding: "12px 20px", color: toast.type === "error" ? T.danger : "#10b981", fontSize: 14, fontWeight: 600, boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }}>
          {toast.type === "error" ? "🗑️" : "✅"} {toast.msg}
        </div>
      )}

      <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        {/* SIDEBAR */}
        <div style={{ width: 240, background: T.sidebar, borderRight: `1px solid ${T.sidebarBorder}`, padding: "24px 12px", display: "flex", flexDirection: "column", gap: 4, flexShrink: 0, transition: "background 0.3s" }}>
          <div style={{ padding: "0 12px 24px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 34, height: 34, background: "linear-gradient(135deg,#01329e,#0144cc)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>🔐</div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Fechadura&Cia</div>
                <div style={{ fontSize: 11, color: T.textMuted }}>Prospecção B2B IA</div>
              </div>
            </div>
          </div>
          {[
            { id: "dashboard", icon: "◈", label: "Dashboard" },
            { id: "leads", icon: "◎", label: "Leads & Empresas" },
            { id: "crm", icon: "◇", label: "CRM & Pipeline" },
            { id: "agenda", icon: "📅", label: "Agenda & Reuniões" },
            { id: "chat", icon: "◆", label: "Consultor IA" },
            { id: "metrics", icon: "◐", label: "Métricas" },
            ...(isGerente ? [{ id: "usuarios", icon: "👥", label: "Usuários" }] : []),
          ].map(item => (
            <div key={item.id} className={`nav ${tab === item.id ? "active" : ""}`} onClick={() => setTab(item.id)}>
              <span>{item.icon}</span><span>{item.label}</span>
              {item.id === "agenda" && reunioesHoje.length > 0 && <span style={{ marginLeft: "auto", background: "#ef4444", borderRadius: 20, padding: "2px 7px", fontSize: 10, color: "#fff", fontWeight: 700 }}>{reunioesHoje.length}</span>}
              {item.id === "chat" && <span style={{ marginLeft: "auto", background: "linear-gradient(135deg,#7c3aed,#01329e)", borderRadius: 20, padding: "2px 7px", fontSize: 10, color: "#fff", fontWeight: 700 }}>IA</span>}
            </div>
          ))}
          <div style={{ marginTop: "auto", padding: "16px 12px", borderTop: `1px solid ${T.sidebarBorder}` }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <div style={{ width: 30, height: 30, background: "linear-gradient(135deg,#01329e,#0144cc)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: "#fff" }}>{(session?.perfil?.nome || "U")[0].toUpperCase()}</div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{session?.perfil?.nome || "Usuário"}</div>
                  <div style={{ fontSize: 11, color: session?.perfil?.papel === "gerente" ? "#10b981" : "#01329e" }}>
                    {session?.perfil?.papel === "gerente" ? "👑 Gerente" : "🧑‍💼 Vendedor"}
                  </div>
                </div>
              </div>
              <button
                onClick={async () => { await auth.signOut(session.token); ls.del("fc_session"); setSession(null); }}
                style={{ width: "100%", background: T.dangerBg, border: `1px solid ${T.dangerBorder}`, borderRadius: 8, padding: "7px", fontSize: 12, color: T.danger, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}
              >Sair →</button>
            </div>
          </div>
        </div>

        {/* MAIN */}
        <div style={{ flex: 1, overflow: "auto" }}>
          <div style={{ padding: "20px 32px", borderBottom: `1px solid ${T.headerBorder}`, display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, background: T.header, zIndex: 10, transition: "background 0.3s" }}>
            <div>
              <h1 style={{ fontSize: 20, fontWeight: 700, color: T.text }}>{{ dashboard: "Dashboard", leads: "Leads & Empresas", crm: "CRM & Pipeline", agenda: "Agenda & Reuniões", chat: "Consultor IA", metrics: "Métricas", usuarios: "Usuários" }[tab]}</h1>
              <p style={{ fontSize: 13, color: T.textMuted, marginTop: 2 }}>{{ dashboard: "Visão geral das oportunidades", leads: `${filteredLeads.length} empresas`, crm: "Pipeline de vendas", agenda: `${reunioesSemana.length} reuniões esta semana`, chat: "Powered by Claude AI · Anthropic", metrics: `${visibleMetrics.length} métricas ativas`, usuarios: "Gerencie sua equipe" }[tab]}</p>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {/* Botão de tema */}
              <button className="theme-toggle" onClick={() => setDarkMode(d => !d)} title={darkMode ? "Tema claro" : "Tema escuro"}>
                {darkMode ? "☀️" : "🌙"}
              </button>
              <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 10, padding: "8px 14px", display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ color: T.textMuted }}>🔍</span>
                <input style={{ background: "none", border: "none", outline: "none", color: T.text, fontFamily: "inherit", fontSize: 13, width: 160 }} placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              {tab === "metrics" && <button className="btn-ghost" onClick={() => setShowCustomizeDash(true)}>⚙️ Personalizar</button>}
              {tab === "leads" && (
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn-ghost" onClick={exportCSV}>📥 Exportar CSV</button>
                  <button className="btn-ghost" onClick={() => setViewMode(v => v === "lista" ? "kanban" : "lista")}>{viewMode === "lista" ? "📋 Kanban" : "📋 Lista"}</button>
                  <button className="btn-ghost" onClick={() => setShowRelatorio(true)}>📊 Relatório</button>
                </div>
              )}
              <button className="btn" onClick={() => { setTab("leads"); setShowAddLead(true); }}>+ Novo Lead</button>
            </div>
          </div>

          <div style={{ padding: 32 }}>

            {/* DASHBOARD */}
            {tab === "dashboard" && (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16, marginBottom: 24 }}>
                  {[
                    { label: "Total Leads", value: leads.length, icon: "◎", color: "#01329e" },
                    { label: "Quentes", value: leads.filter(l => l.status === "quente").length, icon: "🔥", color: "#f97316" },
                    { label: "Reuniões Hoje", value: reunioesHoje.length, icon: "📅", color: "#10b981" },
                    { label: "Esta Semana", value: reunioesSemana.length, icon: "📆", color: "#8b5cf6" },
                  ].map((s, i) => (
                    <div key={i} className="card" style={{ padding: 24 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div>
                          <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 8, fontWeight: 500 }}>{s.label}</div>
                          <div style={{ fontSize: 32, fontWeight: 700, color: T.text }}>{s.value}</div>
                        </div>
                        <div style={{ width: 40, height: 40, background: s.color + "18", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>{s.icon}</div>
                      </div>
                    </div>
                  ))}
                </div>
                {leadsEsquecidos.length > 0 && (
                  <div style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 12, padding: "12px 18px", marginBottom: 16, display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 20 }}>⚠️</span>
                    <div>
                      <span style={{ fontSize: 14, fontWeight: 600, color: "#f59e0b" }}>{leadsEsquecidos.length} lead{leadsEsquecidos.length > 1 ? "s" : ""} sem atividade há mais de 14 dias</span>
                      <div style={{ fontSize: 12, color: "#92400e", marginTop: 2 }}>{leadsEsquecidos.slice(0,3).map(l => l.nome).join(", ")}{leadsEsquecidos.length > 3 ? ` e mais ${leadsEsquecidos.length - 3}...` : ""}</div>
                    </div>
                    <button className="btn-ghost" style={{ marginLeft: "auto", fontSize: 12 }} onClick={() => setTab("leads")}>Ver leads →</button>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
                  <div className="card" style={{ padding: 24 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 20 }}>Pipeline por Etapa</div>
                    {etapas.map(etapa => { const count = leads.filter(l => l.etapa_crm === etapa).length; const pct = leads.length ? Math.round((count / leads.length) * 100) : 0; return (
                      <div key={etapa} style={{ marginBottom: 14 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}><span style={{ fontSize: 13, color: T.textSub }}>{etapa}</span><span style={{ fontSize: 13, fontWeight: 600, color: etapaColors[etapa] }}>{count}</span></div>
                        <div style={{ height: 4, background: T.cardBorder, borderRadius: 4 }}><div style={{ height: "100%", width: `${pct}%`, background: etapaColors[etapa], borderRadius: 4 }} /></div>
                      </div>
                    ); })}
                  </div>
                  <div className="card" style={{ padding: 24 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 16 }}>Próximas Reuniões</div>
                    {reunioesSemana.length === 0 ? <div style={{ textAlign: "center", padding: 24, color: T.textMuted, fontSize: 13 }}>Nenhuma reunião esta semana</div> : reunioesSemana.slice(0, 4).map((r, i) => (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: i < Math.min(reunioesSemana.length, 4) - 1 ? `1px solid ${T.cardBorder}` : "none" }}>
                        <div style={{ width: 36, height: 36, background: "rgba(245,158,11,0.12)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>📅</div>
                        <div><div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{r.titulo}</div><div style={{ fontSize: 12, color: T.textMuted }}>{formatDate(r.data_hora)}</div></div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card" style={{ padding: 24 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 16 }}>Top Leads</div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead><tr style={{ borderBottom: `1px solid ${T.cardBorder}` }}>{["Empresa", "Responsável", "Cidade", "Score", "Status", "Etapa"].map(h => <th key={h} style={{ textAlign: "left", padding: "0 12px 12px 0", fontSize: 11, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>)}</tr></thead>
                    <tbody>{leads.slice(0, 5).map(l => (
                      <tr key={l.id} className="row" onClick={() => { setSelectedLead(l); setTab("leads"); }}>
                        <td style={{ padding: "12px 12px 12px 0", fontSize: 14, fontWeight: 500, color: T.text }}>{l.nome}</td>
                        <td style={{ padding: "12px 12px 12px 0", fontSize: 13, color: T.textSub }}>
                          {l.responsavel ? <span style={{ background: T.pillBg, color: T.pillText, borderRadius: 20, padding: "2px 10px", fontSize: 12, fontWeight: 600 }}>👤 {l.responsavel}</span> : <span style={{ color: T.textMuted }}>—</span>}
                        </td>
                        <td style={{ padding: "12px 12px 12px 0", fontSize: 13, color: T.textSub }}>{l.cidade}</td>
                        <td style={{ padding: "12px 12px 12px 0" }}><span style={{ fontSize: 14, fontWeight: 700, color: scoreColor(l.score) }}>{l.score}</span></td>
                        <td style={{ padding: "12px 12px 12px 0" }}><span className="chip" style={{ background: statusBadge(l.status).bg, color: statusBadge(l.status).color }}>{statusBadge(l.status).label}</span></td>
                        <td><span className="chip" style={{ background: etapaColors[l.etapa_crm] + "20", color: etapaColors[l.etapa_crm] }}>{l.etapa_crm}</span></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            )}

            {/* LEADS */}
            {tab === "leads" && (
              <div style={{ display: "grid", gridTemplateColumns: selectedLead ? "1fr 420px" : "1fr", gap: 16 }}>
                <div>
                  {/* Filtros */}
                  <div className="card" style={{ padding: 16, marginBottom: 16, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                    <select className="input" value={cityFilter} onChange={e => setCityFilter(e.target.value)} style={{ width: 150 }}>{cities.map(c => <option key={c}>{c}</option>)}</select>
                    <select className="input" value={segFilter} onChange={e => setSegFilter(e.target.value)} style={{ width: 170 }}>{segments.map(s => <option key={s}>{s}</option>)}</select>
                    {/* FILTRO POR RESPONSÁVEL */}
                    <select className="input" value={respFilter} onChange={e => setRespFilter(e.target.value)} style={{ width: 170 }}>
                      {responsaveis.map(r => <option key={r}>{r}</option>)}
                    </select>
                    {respFilter !== "Todos" && (
                      <div style={{ display: "flex", alignItems: "center", gap: 6, background: T.pillBg, borderRadius: 20, padding: "5px 12px", fontSize: 12, color: T.pillText, fontWeight: 600 }}>
                        👤 {respFilter}
                        <button onClick={() => setRespFilter("Todos")} style={{ background: "none", border: "none", cursor: "pointer", color: T.pillText, fontSize: 14, lineHeight: 1 }}>×</button>
                      </div>
                    )}
                    <div style={{ marginLeft: "auto", fontSize: 13, color: T.textMuted, display: "flex", alignItems: "center" }}>{filteredLeads.length} leads</div>
                  </div>
                  {viewMode === "kanban" ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12 }}>
                      {etapas.map(etapa => { const etapaLeads = filteredLeads.filter(l => l.etapa_crm === etapa); return (
                        <div key={etapa}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: etapaColors[etapa], textTransform: "uppercase" }}>{etapa}</div>
                            <span className="chip" style={{ background: etapaColors[etapa] + "20", color: etapaColors[etapa], fontSize: 11 }}>{etapaLeads.length}</span>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {etapaLeads.map(l => (
                              <div key={l.id} className="card" style={{ padding: 14, cursor: "pointer", borderLeft: `3px solid ${etapaColors[etapa]}` }} onClick={() => { setSelectedLead(l); setLeadTab("info"); }}>
                                <div style={{ fontSize: 13, fontWeight: 600, color: T.text, marginBottom: 4 }}>{l.nome}</div>
                                {l.responsavel && <div style={{ fontSize: 11, color: T.pillText, fontWeight: 600, marginBottom: 4 }}>👤 {l.responsavel}</div>}
                                <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 8 }}>{l.cidade} · {l.segmento}</div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                  <span style={{ fontSize: 13, color: scoreColor(l.score), fontWeight: 700 }}>{l.score}</span>
                                  <span className="chip" style={{ background: statusBadge(l.status).bg, color: statusBadge(l.status).color, fontSize: 10 }}>{statusBadge(l.status).label}</span>
                                </div>
                                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }} onClick={e => e.stopPropagation()}>
                                  {etapas.filter(e => e !== etapa).slice(0,2).map(e => <button key={e} onClick={() => moverEtapa(l, e)} style={{ background: T.subtleBlock, border: `1px solid ${T.cardBorder}`, borderRadius: 6, padding: "3px 7px", fontSize: 10, color: T.textMuted, cursor: "pointer", fontFamily: "inherit" }}>→ {e}</button>)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ); })}
                    </div>
                  ) : (
                  <div className="card">
                    {loadingLeads ? <div style={{ padding: 40, textAlign: "center", color: T.textMuted }}>Carregando...</div> : (
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead><tr style={{ borderBottom: `1px solid ${T.cardBorder}` }}>{["Empresa", "Responsável", "Segmento", "Cidade", "Score", "Status", "Etapa", "Ações"].map(h => <th key={h} style={{ textAlign: "left", padding: 16, fontSize: 11, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>)}</tr></thead>
                        <tbody>{filteredLeads.map(l => (
                          <tr key={l.id} className="row" style={{ background: selectedLead?.id === l.id ? (darkMode ? "#131b2e" : "#eef3fb") : "transparent" }} onClick={() => { setSelectedLead(l); setLeadTab("info"); }}>
                            <td style={{ padding: 14, fontSize: 14, fontWeight: 600, color: T.text }}>{l.nome}</td>
                            <td style={{ padding: 14 }}>
                              {l.responsavel
                                ? <span style={{ background: T.pillBg, color: T.pillText, borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>👤 {l.responsavel}</span>
                                : <span style={{ color: T.textMuted, fontSize: 12 }}>—</span>
                              }
                            </td>
                            <td style={{ padding: 14, fontSize: 13, color: T.textSub }}>{l.segmento}</td>
                            <td style={{ padding: 14, fontSize: 13, color: T.textSub }}>{l.cidade}</td>
                            <td style={{ padding: 14 }}><span style={{ fontSize: 15, fontWeight: 700, color: scoreColor(l.score) }}>{l.score}</span></td>
                            <td style={{ padding: 14 }}><span className="chip" style={{ background: statusBadge(l.status).bg, color: statusBadge(l.status).color }}>{statusBadge(l.status).label}</span></td>
                            <td style={{ padding: 14 }}><span className="chip" style={{ background: etapaColors[l.etapa_crm] + "20", color: etapaColors[l.etapa_crm] }}>{l.etapa_crm}</span></td>
                            <td style={{ padding: 14 }}>
                              <div style={{ display: "flex", gap: 6 }} onClick={e => e.stopPropagation()}>
                                <button className="btn-edit" onClick={() => { setEditLead({ ...l }); setShowEditLead(true); }}>✏️ Editar</button>
                                <button className="btn-danger" onClick={() => { setSelectedLead(l); setShowDeleteConfirm(true); }}>🗑️</button>
                              </div>
                            </td>
                          </tr>
                        ))}</tbody>
                      </table>
                    )}
                  </div>
                  )}
                </div>

                {/* PAINEL LATERAL */}
                {selectedLead && (
                  <div>
                    <div className="card" style={{ padding: 24, position: "sticky", top: 20 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <div style={{ fontSize: 16, fontWeight: 700, color: T.text }}>{selectedLead.nome}</div>
                        <button onClick={() => setSelectedLead(null)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 20 }}>×</button>
                      </div>
                      <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 10 }}>{selectedLead.cnpj || "CNPJ não informado"}</div>
                      {/* Badge do responsável no painel lateral */}
                      {selectedLead.responsavel && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6, background: T.pillBg, borderRadius: 10, padding: "7px 12px", marginBottom: 12, width: "fit-content" }}>
                          <span style={{ fontSize: 14 }}>👤</span>
                          <span style={{ fontSize: 13, fontWeight: 600, color: T.pillText }}>Responsável: {selectedLead.responsavel}</span>
                        </div>
                      )}
                      <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>
                        <span className="chip" style={{ background: statusBadge(selectedLead.status).bg, color: statusBadge(selectedLead.status).color }}>{statusBadge(selectedLead.status).label}</span>
                        <span className="chip" style={{ background: etapaColors[selectedLead.etapa_crm] + "20", color: etapaColors[selectedLead.etapa_crm] }}>{selectedLead.etapa_crm}</span>
                      </div>
                      <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
                        <button className="btn-edit" style={{ flex: 1 }} onClick={() => { setEditLead({ ...selectedLead }); setShowEditLead(true); }}>✏️ Editar Lead</button>
                        <button className="btn-danger" onClick={() => setShowDeleteConfirm(true)}>🗑️ Apagar</button>
                      </div>
                      <div style={{ display: "flex", gap: 4, marginBottom: 20, background: darkMode ? "#070b14" : T.bg, borderRadius: 10, padding: 4 }}>
                        {[{ id: "info", label: "📋 Info" }, { id: "atividades", label: "📞 Atividades" }, { id: "reunioes", label: "📅 Reuniões" }].map(t => (
                          <button key={t.id} className={`ltab ${leadTab === t.id ? "active" : ""}`} style={{ flex: 1, fontSize: 12 }} onClick={() => setLeadTab(t.id)}>{t.label}</button>
                        ))}
                      </div>

                      {leadTab === "info" && (
                        <div>
                          <div style={{ background: T.subtleBlock, borderRadius: 12, padding: 16, marginBottom: 16 }}>
                            <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 6, fontWeight: 600, textTransform: "uppercase" }}>Lead Score</div>
                            <div style={{ fontSize: 32, fontWeight: 700, color: scoreColor(selectedLead.score) }}>{selectedLead.score}<span style={{ fontSize: 14, color: T.textMuted }}>/100</span></div>
                            <div style={{ height: 5, background: T.cardBorder, borderRadius: 4, marginTop: 8 }}><div style={{ height: "100%", width: `${selectedLead.score}%`, background: scoreColor(selectedLead.score), borderRadius: 4 }} /></div>
                          </div>
                          {[["📍 Cidade", selectedLead.cidade], ["📞 Telefone", selectedLead.telefone || "—"], ["✉️ Email", selectedLead.email || "—"], ["🏢 Segmento", selectedLead.segmento], ["💰 Potencial", selectedLead.potencial]].map(([k, v], i) => (
                            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: `1px solid ${T.cardBorder}` }}><span style={{ fontSize: 13, color: T.textMuted }}>{k}</span><span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>{v}</span></div>
                          ))}
                          {selectedLead.observacoes && <div style={{ marginTop: 12, background: T.subtleBlock, borderRadius: 10, padding: 12, fontSize: 13, color: T.textSub }}>{selectedLead.observacoes}</div>}
                          <div style={{ marginTop: 16 }}>
                            <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 8, fontWeight: 600, textTransform: "uppercase" }}>Mover Etapa</div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                              {etapas.map(e => <button key={e} onClick={() => moverEtapa(selectedLead, e)} style={{ background: selectedLead.etapa_crm === e ? etapaColors[e] + "30" : T.subtleBlock, border: `1px solid ${selectedLead.etapa_crm === e ? etapaColors[e] : T.cardBorder}`, borderRadius: 8, padding: "5px 10px", fontSize: 11, color: selectedLead.etapa_crm === e ? etapaColors[e] : T.textMuted, cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}>{e}</button>)}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                            <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => { setChatInput(`Crie estratégia para ${selectedLead.nome}, ${selectedLead.segmento} em ${selectedLead.cidade}`); setTab("chat"); }}>💬 IA</button>
                            <button className="btn-ghost btn-sm" style={{ flex: 1 }} onClick={() => { setLeadTab("reunioes"); setShowAddReuniao(true); }}>📅 Reunião</button>
                          </div>
                        </div>
                      )}

                      {leadTab === "atividades" && (
                        <div>
                          <button className="btn btn-sm" style={{ width: "100%", marginBottom: 16 }} onClick={() => setShowAddAtividade(true)}>+ Registrar Contato</button>
                          {atividades.length === 0 ? <div style={{ textAlign: "center", padding: 24, color: T.textMuted, fontSize: 13 }}>Nenhuma atividade ainda</div> : atividades.map((a, i) => (
                            <div key={i} style={{ display: "flex", gap: 12, padding: "12px 0", borderBottom: `1px solid ${T.cardBorder}` }}>
                              <div style={{ width: 32, height: 32, background: (tipoAtividade[a.tipo]?.color || T.textMuted) + "20", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>{tipoAtividade[a.tipo]?.icon || "📌"}</div>
                              <div><div style={{ fontSize: 12, color: tipoAtividade[a.tipo]?.color, fontWeight: 600, marginBottom: 3 }}>{tipoAtividade[a.tipo]?.label}</div><div style={{ fontSize: 13, color: T.text }}>{a.descricao}</div><div style={{ fontSize: 11, color: T.textMuted, marginTop: 3 }}>{formatDate(a.data_hora)}</div></div>
                            </div>
                          ))}
                        </div>
                      )}

                      {leadTab === "reunioes" && (
                        <div>
                          <button className="btn btn-sm" style={{ width: "100%", marginBottom: 16 }} onClick={() => setShowAddReuniao(true)}>+ Agendar Reunião</button>
                          {reunioes.length === 0 ? <div style={{ textAlign: "center", padding: 24, color: T.textMuted, fontSize: 13 }}>Nenhuma reunião ainda</div> : reunioes.map((r, i) => (
                            <div key={i} style={{ background: T.subtleBlock, borderRadius: 12, padding: 14, marginBottom: 10 }}>
                              <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 6 }}>{r.titulo}</div>
                              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6 }}>📅 {formatDate(r.data_hora)} · {r.tipo}</div>
                              {r.notas && <div style={{ fontSize: 12, color: T.textSub }}>{r.notas}</div>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* CRM */}
            {tab === "crm" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12 }}>
                {etapas.map(etapa => { const etapaLeads = leads.filter(l => l.etapa_crm === etapa); return (
                  <div key={etapa}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: etapaColors[etapa], textTransform: "uppercase" }}>{etapa}</div>
                      <span className="chip" style={{ background: etapaColors[etapa] + "20", color: etapaColors[etapa], fontSize: 11 }}>{etapaLeads.length}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {etapaLeads.map(l => (
                        <div key={l.id} className="card" style={{ padding: 14, cursor: "pointer" }} onClick={() => { setSelectedLead(l); setLeadTab("info"); setTab("leads"); }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: T.text, marginBottom: 4 }}>{l.nome}</div>
                          {l.responsavel && (
                            <div style={{ fontSize: 11, color: T.pillText, fontWeight: 600, marginBottom: 4, display: "flex", alignItems: "center", gap: 4 }}>
                              <span>👤</span><span>{l.responsavel}</span>
                            </div>
                          )}
                          <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 8 }}>{l.cidade} · {l.segmento}</div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                            <span style={{ fontSize: 13, color: scoreColor(l.score), fontWeight: 700 }}>{l.score}</span>
                            <span className="chip" style={{ background: statusBadge(l.status).bg, color: statusBadge(l.status).color, fontSize: 10 }}>{statusBadge(l.status).label}</span>
                          </div>
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }} onClick={e => e.stopPropagation()}>
                            {etapas.filter(e => e !== etapa).slice(0, 2).map(e => <button key={e} onClick={() => moverEtapa(l, e)} style={{ background: T.subtleBlock, border: `1px solid ${T.cardBorder}`, borderRadius: 6, padding: "3px 7px", fontSize: 10, color: T.textMuted, cursor: "pointer", fontFamily: "inherit" }}>→ {e}</button>)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ); })}
              </div>
            )}

            {/* AGENDA */}
            {tab === "agenda" && (
              <div>
                {leadsEsquecidos.length > 0 && (
                  <div style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 12, padding: "12px 18px", marginBottom: 16, display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 20 }}>⚠️</span>
                    <div>
                      <span style={{ fontSize: 14, fontWeight: 600, color: "#f59e0b" }}>{leadsEsquecidos.length} lead{leadsEsquecidos.length > 1 ? "s" : ""} sem atividade há mais de 14 dias</span>
                      <div style={{ fontSize: 12, color: "#92400e", marginTop: 2 }}>{leadsEsquecidos.slice(0,3).map(l => l.nome).join(", ")}{leadsEsquecidos.length > 3 ? ` e mais ${leadsEsquecidos.length - 3}...` : ""}</div>
                    </div>
                    <button className="btn-ghost" style={{ marginLeft: "auto", fontSize: 12 }} onClick={() => setTab("leads")}>Ver leads →</button>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
                  <div className="card" style={{ padding: 24 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>🔥 Hoje</div>
                      <span className="chip" style={{ background: "rgba(239,68,68,0.1)", color: "#ef4444" }}>{reunioesHoje.length}</span>
                    </div>
                    {reunioesHoje.length === 0 ? <div style={{ textAlign: "center", padding: 32, color: T.textMuted, fontSize: 13 }}>Nenhuma reunião hoje</div> : reunioesHoje.map((r, i) => (
                      <div key={i} style={{ background: T.subtleBlock, borderRadius: 12, padding: 14, marginBottom: 10 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 4 }}>{r.titulo}</div>
                        <div style={{ fontSize: 12, color: T.textMuted }}>⏰ {formatDate(r.data_hora)} · {r.tipo}</div>
                      </div>
                    ))}
                  </div>
                  <div className="card" style={{ padding: 24 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>📅 Próximos 7 dias</div>
                      <span className="chip" style={{ background: T.pillBg, color: T.pillText }}>{reunioesSemana.length}</span>
                    </div>
                    {reunioesSemana.length === 0 ? <div style={{ textAlign: "center", padding: 32, color: T.textMuted, fontSize: 13 }}>Nenhuma reunião esta semana</div> : reunioesSemana.map((r, i) => (
                      <div key={i} style={{ display: "flex", gap: 12, padding: "12px 0", borderBottom: i < reunioesSemana.length - 1 ? `1px solid ${T.cardBorder}` : "none" }}>
                        <div style={{ width: 38, height: 38, background: "rgba(245,158,11,0.12)", borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: "#f59e0b" }}>{new Date(r.data_hora).getDate()}</div>
                          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>{new Date(r.data_hora).toLocaleString("pt-BR", { month: "short" })}</div>
                        </div>
                        <div><div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{r.titulo}</div><div style={{ fontSize: 12, color: T.textMuted }}>{new Date(r.data_hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {r.tipo}</div></div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card" style={{ padding: 24 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 16 }}>Todas as Reuniões</div>
                  {todasReunioes.length === 0 ? <div style={{ textAlign: "center", padding: 32, color: T.textMuted, fontSize: 13 }}>Nenhuma reunião cadastrada ainda.</div> : (
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead><tr style={{ borderBottom: `1px solid ${T.cardBorder}` }}>{["Título", "Data/Hora", "Tipo", "Status"].map(h => <th key={h} style={{ textAlign: "left", padding: "0 12px 12px 0", fontSize: 11, color: T.textMuted, fontWeight: 600, textTransform: "uppercase" }}>{h}</th>)}</tr></thead>
                      <tbody>{todasReunioes.map((r, i) => (
                        <tr key={i} className="row">
                          <td style={{ padding: "12px 12px 12px 0", fontSize: 14, fontWeight: 600, color: T.text }}>{r.titulo}</td>
                          <td style={{ padding: "12px 12px 12px 0", fontSize: 13, color: T.textSub }}>{formatDate(r.data_hora)}</td>
                          <td style={{ padding: "12px 12px 12px 0" }}><span className="chip" style={{ background: T.pillBg, color: T.pillText }}>{r.tipo}</span></td>
                          <td><span className="chip" style={{ background: "rgba(16,185,129,0.1)", color: "#10b981" }}>{r.status}</span></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {/* METAS */}
            {tab === "metas" && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>🎯 Metas por Vendedor</div>
                  <button className="btn" onClick={() => setShowMetas(true)}>+ Definir Metas</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16 }}>
                  {Object.entries(metricasRelatorio.porResponsavel).map(([resp, total]) => {
                    const meta = metaVendedor[resp] || 10;
                    const pct = Math.min(100, Math.round((total / meta) * 100));
                    const fechados = leads.filter(l => l.responsavel === resp && l.etapa_crm === "Fechado").length;
                    return (
                      <div key={resp} className="card" style={{ padding: 24 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                          <div style={{ fontSize: 15, fontWeight: 700, color: T.text }}>👤 {resp}</div>
                          <span className="chip" style={{ background: pct >= 100 ? "rgba(16,185,129,0.1)" : T.pillBg, color: pct >= 100 ? "#10b981" : T.pillText }}>{pct}%</span>
                        </div>
                        <div style={{ marginBottom: 8 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: T.textMuted, marginBottom: 6 }}>
                            <span>Leads captados</span><span style={{ fontWeight: 700, color: T.text }}>{total} / {meta}</span>
                          </div>
                          <div style={{ height: 8, background: T.cardBorder, borderRadius: 4 }}>
                            <div style={{ height: "100%", width: `${pct}%`, background: pct >= 100 ? "#10b981" : pct >= 70 ? "#f59e0b" : "#01329e", borderRadius: 4, transition: "width 0.5s" }} />
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
                          <div style={{ textAlign: "center" }}>
                            <div style={{ fontSize: 20, fontWeight: 700, color: "#10b981" }}>{fechados}</div>
                            <div style={{ fontSize: 11, color: T.textMuted }}>Fechados</div>
                          </div>
                          <div style={{ textAlign: "center" }}>
                            <div style={{ fontSize: 20, fontWeight: 700, color: "#f59e0b" }}>{leads.filter(l => l.responsavel === resp && l.status === "quente").length}</div>
                            <div style={{ fontSize: 11, color: T.textMuted }}>Quentes</div>
                          </div>
                          <div style={{ textAlign: "center" }}>
                            <div style={{ fontSize: 20, fontWeight: 700, color: scoreColor(Math.round(leads.filter(l => l.responsavel === resp).reduce((a,l)=>a+(l.score||0),0)/total)) }}>{Math.round(leads.filter(l => l.responsavel === resp).reduce((a,l)=>a+(l.score||0),0)/total)}</div>
                            <div style={{ fontSize: 11, color: T.textMuted }}>Score médio</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {Object.keys(metricasRelatorio.porResponsavel).length === 0 && (
                  <div className="card" style={{ padding: 48, textAlign: "center", color: T.textMuted }}>
                    Nenhum lead com responsável definido ainda.
                  </div>
                )}
              </div>
            )}

            {/* USUARIOS */}
            {tab === "usuarios" && isGerente && (
              <div>
                <div className="card" style={{ padding: 32, marginBottom: 16 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: T.text, marginBottom: 8 }}>👥 Gerenciar Equipe</div>
                  <div style={{ fontSize: 13, color: T.textMuted, marginBottom: 24 }}>Adicione vendedores enviando o link de cadastro abaixo:</div>
                  <div style={{ background: T.subtleBlock, border: `1px solid ${T.subtleBlockBorder}`, borderRadius: 12, padding: 20, marginBottom: 20 }}>
                    <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 8, fontWeight: 600 }}>📋 COMO ADICIONAR UM VENDEDOR</div>
                    <div style={{ fontSize: 13, color: T.textSub, lineHeight: 1.8 }}>
                      1. Vá em <span style={{ color: "#01329e" }}>Supabase → Authentication → Users</span><br/>
                      2. Clique em <strong style={{ color: T.text }}>Add user → Create new user</strong><br/>
                      3. Coloque o email e senha do vendedor<br/>
                      4. O vendedor já pode fazer login como <span style={{ color: "#01329e" }}>Vendedor</span>
                    </div>
                  </div>
                  <div style={{ background: T.subtleBlock, border: `1px solid ${T.subtleBlockBorder}`, borderRadius: 12, padding: 20 }}>
                    <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 8, fontWeight: 600 }}>👑 PROMOVER A GERENTE</div>
                    <div style={{ fontSize: 13, color: T.textSub, marginBottom: 12, lineHeight: 1.8 }}>
                      Para promover alguém a gerente, rode no Editor SQL:
                    </div>
                    <div style={{ background: darkMode ? "#070b14" : "#eef3fb", border: `1px solid ${T.pillBg}`, borderRadius: 8, padding: 14, fontFamily: "monospace", fontSize: 12, color: "#01329e" }}>
                      UPDATE perfis SET papel = 'gerente'<br/>
                      WHERE email = 'email@vendedor.com';
                    </div>
                  </div>
                </div>
                <div className="card" style={{ padding: 24 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 4 }}>Sua Conta</div>
                  <div style={{ fontSize: 13, color: T.textMuted, marginBottom: 20 }}>Informações do seu perfil de gerente</div>
                  {[["Nome", session?.perfil?.nome], ["Email", session?.perfil?.email], ["Papel", session?.perfil?.papel === "gerente" ? "👑 Gerente" : "🧑‍💼 Vendedor"]].map(([k, v], i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: `1px solid ${T.cardBorder}` }}>
                      <span style={{ fontSize: 13, color: T.textMuted }}>{k}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CHAT */}
            {tab === "chat" && (
              <div style={{ maxWidth: 800, margin: "0 auto" }}>
                <div className="card" style={{ height: "calc(100vh - 280px)", display: "flex", flexDirection: "column" }}>
                  <div style={{ padding: "16px 20px", borderBottom: `1px solid ${T.cardBorder}`, display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#7c3aed,#01329e)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>◆</div>
                    <div><div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>Consultor IA Comercial</div><div style={{ fontSize: 12, color: "#10b981" }}>● Claude IA · Especialista B2B · Fechadura&Cia</div></div>
                  </div>
                  <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
                    {chat.map((m, i) => (
                      <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
                        {m.role === "assistant" && <div style={{ width: 28, height: 28, background: "linear-gradient(135deg,#7c3aed,#01329e)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, marginRight: 8, flexShrink: 0, alignSelf: "flex-end", color: "#fff" }}>◆</div>}
                        <div style={m.role === "user"
                          ? { background: T.chatUser, color: "#fff", borderRadius: "18px 18px 4px 18px", padding: "12px 16px", maxWidth: "75%", fontSize: 14 }
                          : { background: T.chatAssistant, border: `1px solid ${T.chatAssistantBorder}`, color: T.chatAssistantText, borderRadius: "18px 18px 18px 4px", padding: "12px 16px", maxWidth: "82%", fontSize: 14, lineHeight: 1.7, whiteSpace: "pre-line" }
                        }>{m.text}</div>
                      </div>
                    ))}
                    {typing && <div style={{ display: "flex", gap: 8 }}><div style={{ width: 28, height: 28, background: "linear-gradient(135deg,#7c3aed,#01329e)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#fff" }}>◆</div><div style={{ background: T.chatAssistant, border: `1px solid ${T.chatAssistantBorder}`, borderRadius: "18px 18px 18px 4px", padding: "14px 18px", display: "flex", gap: 5 }}>{[0,1,2].map(j => <span key={j} className="pulse" style={{ animationDelay: `${j*0.2}s`, display: "inline-block", width: 7, height: 7, background: T.textMuted, borderRadius: "50%" }} />)}</div></div>}
                    <div ref={chatEndRef} />
                  </div>
                  <div style={{ padding: "0 16px 16px" }}>
                    <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                      {["Melhor abordagem para construtora", "Roteiro para reunião", "Argumentos para indústria", "Estratégia para condomínio"].map((p, i) => <button key={i} onClick={() => sendChat(p)} disabled={typing} style={{ background: T.subtleBlock, border: `1px solid ${T.cardBorder}`, borderRadius: 20, padding: "6px 14px", fontSize: 12, color: T.textSub, cursor: "pointer", fontFamily: "inherit" }}>{p}</button>)}
                    </div>
                    <div style={{ display: "flex", gap: 10 }}>
                      <input className="input" value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === "Enter" && sendChat()} placeholder="Pergunte sobre estratégias, clientes, produtos..." disabled={typing} />
                      <button className="btn" onClick={() => sendChat()} disabled={typing || !chatInput.trim()} style={{ whiteSpace: "nowrap" }}>{typing ? "..." : "Enviar →"}</button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* METRICS */}
            {tab === "metrics" && (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16, marginBottom: 24 }}>
                  {visibleMetrics.map(m => (
                    <div key={m.id} className="metric-card">
                      <div className="metric-actions">
                        <button className="btn-edit" style={{ padding: "4px 10px", fontSize: 11 }} onClick={() => { setEditingMetric({ ...m }); setShowEditMetric(true); }}>✏️ Editar</button>
                      </div>
                      <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 8, fontWeight: 600, textTransform: "uppercase" }}>{m.icon} {m.label}</div>
                      <div style={{ fontSize: 34, fontWeight: 700, color: m.color }}>{m.value}</div>
                    </div>
                  ))}
                </div>
                <div className="card" style={{ padding: 24, marginBottom: 16 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: T.text, marginBottom: 20 }}>Leads por Segmento</div>
                  {segments.filter(s => s !== "Todos").map((seg, i) => {
                    const count = leads.filter(l => l.segmento === seg).length;
                    const pct = leads.length ? Math.round((count / leads.length) * 100) : 0;
                    const colors = ["#01329e", "#8b5cf6", "#10b981", "#f59e0b", "#f97316"];
                    return (
                      <div key={seg} style={{ marginBottom: 16 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}><span style={{ fontSize: 13, color: T.textSub }}>{seg}</span><span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{count} leads</span></div>
                        <div style={{ height: 7, background: T.cardBorder, borderRadius: 8 }}><div style={{ height: "100%", width: `${pct}%`, background: colors[i], borderRadius: 8 }} /></div>
                      </div>
                    );
                  })}
                </div>
                <div style={{ textAlign: "center" }}>
                  <button className="btn-ghost" onClick={() => setShowCustomizeDash(true)}>⚙️ Personalizar métricas visíveis</button>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      {/* MODAL NOVO LEAD */}
      {showAddLead && <LeadForm {...leadFormProps} data={newLead} setData={setNewLead} onSave={saveLead} onCancel={() => setShowAddLead(false)} title="+ Novo Lead" />}

      {/* MODAL EDITAR LEAD */}
      {showEditLead && editLead && <LeadForm {...leadFormProps} data={editLead} setData={setEditLead} onSave={saveEditLead} onCancel={() => setShowEditLead(false)} title="✏️ Editar Lead" />}

      {/* MODAL CONFIRMAR EXCLUSÃO */}
      {showDeleteConfirm && (
        <div className="overlay">
          <div className="modal" style={{ width: 400, textAlign: "center" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🗑️</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: T.text, marginBottom: 8 }}>Apagar Lead?</div>
            <div style={{ fontSize: 14, color: T.textMuted, marginBottom: 24 }}>Esta ação não pode ser desfeita.<br /><strong style={{ color: T.danger }}>{selectedLead?.nome}</strong> será removido permanentemente.</div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn-danger" style={{ flex: 1, padding: "12px", fontSize: 14, borderRadius: 10 }} onClick={deleteLead} disabled={saving}>{saving ? "Apagando..." : "Sim, apagar"}</button>
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowDeleteConfirm(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL REGISTRAR ATIVIDADE */}
      {showAddAtividade && (
        <div className="overlay">
          <div className="modal" style={{ width: 440 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>📞 Registrar Contato</div>
              <button onClick={() => setShowAddAtividade(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 22 }}>×</button>
            </div>
            <div style={{ fontSize: 13, color: T.textMuted, marginBottom: 16 }}>Lead: <span style={{ color: T.text, fontWeight: 600 }}>{selectedLead?.nome}</span></div>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 8, fontWeight: 600 }}>Tipo</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {Object.entries(tipoAtividade).map(([key, val]) => <button key={key} onClick={() => setNewAtiv(p => ({ ...p, tipo: key }))} style={{ background: newAtiv.tipo === key ? val.color + "20" : T.subtleBlock, border: `1px solid ${newAtiv.tipo === key ? val.color : T.cardBorder}`, borderRadius: 10, padding: "8px 14px", fontSize: 13, color: newAtiv.tipo === key ? val.color : T.textSub, cursor: "pointer", fontFamily: "inherit" }}>{val.icon} {val.label}</button>)}
              </div>
            </div>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Data e Hora</div>
              <input type="datetime-local" className="input" value={newAtiv.data_hora} onChange={e => setNewAtiv(p => ({ ...p, data_hora: e.target.value }))} />
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Descrição *</div>
              <textarea className="input" rows={3} placeholder="Descreva o contato..." value={newAtiv.descricao} onChange={e => setNewAtiv(p => ({ ...p, descricao: e.target.value }))} style={{ resize: "vertical" }} />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn" style={{ flex: 1 }} onClick={saveAtividade} disabled={saving}>{saving ? "Salvando..." : "💾 Registrar"}</button>
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowAddAtividade(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL AGENDAR REUNIÃO */}
      {showAddReuniao && (
        <div className="overlay">
          <div className="modal" style={{ width: 440 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>📅 Agendar Reunião</div>
              <button onClick={() => setShowAddReuniao(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 22 }}>×</button>
            </div>
            <div style={{ fontSize: 13, color: T.textMuted, marginBottom: 16 }}>Lead: <span style={{ color: T.text, fontWeight: 600 }}>{selectedLead?.nome}</span></div>
            {[["Título *", "titulo", "text", "Apresentação de produtos"], ["Data e Hora *", "data_hora", "datetime-local", ""]].map(([label, key, type, ph]) => (
              <div key={key} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>{label}</div>
                <input type={type} className="input" placeholder={ph} value={newReuniao[key]} onChange={e => setNewReuniao(p => ({ ...p, [key]: e.target.value }))} />
              </div>
            ))}
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Tipo</div>
              <div style={{ display: "flex", gap: 8 }}>
                {["presencial", "video", "telefone"].map(t => <button key={t} onClick={() => setNewReuniao(p => ({ ...p, tipo: t }))} style={{ flex: 1, background: newReuniao.tipo === t ? T.pillBg : T.subtleBlock, border: `1px solid ${newReuniao.tipo === t ? "#01329e" : T.cardBorder}`, borderRadius: 10, padding: 9, fontSize: 13, color: newReuniao.tipo === t ? T.pillText : T.textSub, cursor: "pointer", fontFamily: "inherit" }}>{{ presencial: "🤝 Presencial", video: "📹 Vídeo", telefone: "📞 Telefone" }[t]}</button>)}
              </div>
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Observações</div>
              <textarea className="input" rows={3} placeholder="Pauta, objetivo..." value={newReuniao.notas} onChange={e => setNewReuniao(p => ({ ...p, notas: e.target.value }))} style={{ resize: "vertical" }} />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn" style={{ flex: 1 }} onClick={saveReuniao} disabled={saving}>{saving ? "Salvando..." : "📅 Agendar"}</button>
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowAddReuniao(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PERSONALIZAR DASHBOARD */}
      {showCustomizeDash && (
        <div className="overlay">
          <div className="modal" style={{ width: 480 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>⚙️ Personalizar Métricas</div>
              <button onClick={() => setShowCustomizeDash(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 22 }}>×</button>
            </div>
            <div style={{ fontSize: 13, color: T.textMuted, marginBottom: 20 }}>Escolha quais métricas aparecem no dashboard:</div>
            {metrics.map(m => (
              <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 0", borderBottom: `1px solid ${T.cardBorder}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{ width: 36, height: 36, background: m.color + "18", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>{m.icon}</div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500, color: T.text }}>{m.label}</div>
                    <div style={{ fontSize: 13, color: m.color, fontWeight: 700 }}>{m.value}</div>
                  </div>
                </div>
                <div className={`toggle-switch ${m.visible ? "on" : ""}`} onClick={() => toggleMetricVisibility(m.id)}>
                  <div className="toggle-knob" />
                </div>
              </div>
            ))}
            <button className="btn" style={{ width: "100%", marginTop: 20 }} onClick={() => { setShowCustomizeDash(false); showToast("Dashboard personalizado!"); }}>✅ Salvar preferências</button>
          </div>
        </div>
      )}

      {/* MODAL RELATÓRIO */}
      {showRelatorio && (
        <div className="overlay">
          <div className="modal" style={{ width: 560 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>📊 Relatório de Desempenho</div>
              <button onClick={() => setShowRelatorio(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 22 }}>×</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
              {[
                { label: "Total Leads", value: metricasRelatorio.totalLeads, color: "#01329e", icon: "◎" },
                { label: "Fechados", value: metricasRelatorio.fechados, color: "#10b981", icon: "✅" },
                { label: "Taxa de Conversão", value: metricasRelatorio.taxaConversao + "%", color: "#8b5cf6", icon: "🎯" },
                { label: "Score Médio", value: metricasRelatorio.scoreMedia, color: "#f59e0b", icon: "⭐" },
                { label: "Quentes", value: metricasRelatorio.quentes, color: "#ef4444", icon: "🔥" },
                { label: "Esquecidos", value: leadsEsquecidos.length, color: "#f97316", icon: "⚠️" },
              ].map((m, i) => (
                <div key={i} style={{ background: T.subtleBlock, borderRadius: 12, padding: 16, textAlign: "center" }}>
                  <div style={{ fontSize: 20 }}>{m.icon}</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: m.color, marginTop: 4 }}>{m.value}</div>
                  <div style={{ fontSize: 11, color: T.textMuted, marginTop: 2 }}>{m.label}</div>
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: T.text, marginBottom: 12 }}>Leads por Responsável</div>
              {Object.entries(metricasRelatorio.porResponsavel).sort((a,b)=>b[1]-a[1]).map(([resp, count]) => (
                <div key={resp} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                    <span style={{ color: T.text, fontWeight: 500 }}>👤 {resp}</span>
                    <span style={{ color: T.pillText, fontWeight: 700 }}>{count} leads</span>
                  </div>
                  <div style={{ height: 5, background: T.cardBorder, borderRadius: 4 }}>
                    <div style={{ height: "100%", width: `${Math.round((count/metricasRelatorio.totalLeads)*100)}%`, background: "#01329e", borderRadius: 4 }} />
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: T.text, marginBottom: 12 }}>Pipeline</div>
              {etapas.map(e => { const count = leads.filter(l => l.etapa_crm === e).length; return (
                <div key={e} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${T.cardBorder}` }}>
                  <span style={{ fontSize: 13, color: T.textSub }}>{e}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: etapaColors[e] }}>{count}</span>
                </div>
              ); })}
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => { exportCSV(); setShowRelatorio(false); }}>📥 Exportar CSV</button>
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowRelatorio(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL METAS */}
      {showMetas && (
        <div className="overlay">
          <div className="modal" style={{ width: 440 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>🎯 Definir Metas</div>
              <button onClick={() => setShowMetas(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 22 }}>×</button>
            </div>
            <div style={{ fontSize: 13, color: T.textMuted, marginBottom: 20 }}>Meta mensal de leads por vendedor:</div>
            {Object.keys(metricasRelatorio.porResponsavel).length === 0 ? (
              <div style={{ textAlign: "center", padding: 32, color: T.textMuted, fontSize: 13 }}>Nenhum vendedor com leads ainda.</div>
            ) : Object.keys(metricasRelatorio.porResponsavel).map(resp => (
              <div key={resp} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${T.cardBorder}` }}>
                <span style={{ fontSize: 14, color: T.text, flex: 1 }}>👤 {resp}</span>
                <input type="number" className="input" style={{ width: 100 }} min="1" max="999"
                  value={editMeta[resp] ?? (metaVendedor[resp] || 10)}
                  onChange={e => setEditMeta(p => ({ ...p, [resp]: parseInt(e.target.value) || 10 }))}
                />
                <span style={{ fontSize: 12, color: T.textMuted }}>leads/mês</span>
              </div>
            ))}
            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => { setMetaVendedor(p => ({ ...p, ...editMeta })); setShowMetas(false); showToast("Metas salvas!"); }}>💾 Salvar</button>
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowMetas(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITAR MÉTRICA */}
      {showEditMetric && editingMetric && (
        <div className="overlay">
          <div className="modal" style={{ width: 400 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: T.text }}>✏️ Editar Métrica</div>
              <button onClick={() => setShowEditMetric(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 22 }}>×</button>
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Nome da Métrica</div>
              <input className="input" value={editingMetric.label} onChange={e => setEditingMetric(p => ({ ...p, label: e.target.value }))} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 6, fontWeight: 600 }}>Valor</div>
              <input className="input" value={editingMetric.value} onChange={e => setEditingMetric(p => ({ ...p, value: e.target.value }))} placeholder="Ex: R$ 184, 18,4%, 340%" />
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 8, fontWeight: 600 }}>Cor</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {["#10b981", "#01329e", "#8b5cf6", "#f59e0b", "#f97316", "#ef4444", "#60a5fa"].map(c => (
                  <div key={c} onClick={() => setEditingMetric(p => ({ ...p, color: c }))} style={{ width: 32, height: 32, background: c, borderRadius: 8, cursor: "pointer", border: editingMetric.color === c ? "3px solid #0f172a" : "3px solid transparent", opacity: 0.9 }} />
                ))}
              </div>
            </div>
            <div style={{ background: T.subtleBlock, borderRadius: 12, padding: 16, marginBottom: 20, textAlign: "center" }}>
              <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4 }}>Preview</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: editingMetric.color }}>{editingMetric.value}</div>
              <div style={{ fontSize: 12, color: T.textSub }}>{editingMetric.label}</div>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn" style={{ flex: 1 }} onClick={saveMetricValue}>💾 Salvar</button>
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setShowEditMetric(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}