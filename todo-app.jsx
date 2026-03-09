import { useState, useRef, useEffect } from "react";

// ─── הדבק את הפרטים שלך מ-Supabase כאן ───────────────────────────────────
const SUPABASE_URL = "https://lznrfpuggocinimrqwpl.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx6bnJmcHVnZ29jaW5pbXJxd3BsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI5MjY2OTIsImV4cCI6MjA4ODUwMjY5Mn0.WuhjoT5E6L9JKTC28zYi_4XagkfbJ4I3PxYal0bsuVw";
// ────────────────────────────────────────────────────────────────────────────

// ── שכבת ה-API ──────────────────────────────────────────────────────────────
// תיקון באג 1 ו-2: הוספת בדיקת res.ok בכל הפונקציות
const buildHeaders = () => ({
  "Content-Type": "application/json",
  "apikey": SUPABASE_ANON_KEY,
  "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
  "Prefer": "return=representation",
});

const api = {
  async getAll() {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/todos?order=created_at.asc`, {
      headers: buildHeaders(),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  async create(todo) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/todos`, {
      method: "POST",
      headers: buildHeaders(),
      body: JSON.stringify(todo),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data[0];
  },

  async update(id, changes) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/todos?id=eq.${id}`, {
      method: "PATCH",
      headers: buildHeaders(),
      body: JSON.stringify(changes),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data[0];
  },

  async delete(id) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/todos?id=eq.${id}`, {
      method: "DELETE",
      headers: buildHeaders(),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  },
};

// ── קבועים ──────────────────────────────────────────────────────────────────
const FILTERS = ["הכל", "פעיל", "הושלם"];

const PRIORITIES = {
  low:    { label: "נמוכה",  color: "#6ee7b7" },
  medium: { label: "בינונית", color: "#fbbf24" },
  high:   { label: "גבוהה",  color: "#f87171" },
};

const sortByDate = (arr) =>
  [...arr].sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));

// ── הקומפוננטה הראשית ────────────────────────────────────────────────────────
export default function TodoApp() {
  const [todos, setTodos]       = useState([]);
  const [input, setInput]       = useState("");
  const [priority, setPriority] = useState("medium");
  const [filter, setFilter]     = useState("הכל");
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText]   = useState("");
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const inputRef  = useRef(null);
  const savingRef = useRef(false); // תיקון באג 6: מניעת שמירה כפולה

  // טעינה ראשונית
  useEffect(() => {
    api.getAll()
      .then(data => setTodos(data))
      .catch(() => setError("לא הצלחנו להתחבר ל-Supabase. בדוק את הפרטים."))
      .finally(() => setLoading(false));
  }, []);

  // הוספת משימה
  const addTodo = async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setError(null); // תיקון באג 3
    setInput("");
    const optimistic = {
      id: `tmp-${Date.now()}`,
      text: trimmed,
      completed: false,
      priority,
      created_at: new Date().toISOString(), // תיקון באג 5
    };
    setTodos(prev => [...prev, optimistic]);
    try {
      const created = await api.create({ text: trimmed, completed: false, priority });
      setTodos(prev => prev.map(t => t.id === optimistic.id ? created : t));
    } catch {
      setTodos(prev => prev.filter(t => t.id !== optimistic.id));
      setError("שגיאה בשמירת המשימה.");
    }
    inputRef.current?.focus();
  };

  // סימון הושלם / לא הושלם
  const toggleTodo = async (todo) => {
    setError(null); // תיקון באג 3
    setTodos(prev => prev.map(t => t.id === todo.id ? { ...t, completed: !t.completed } : t));
    try {
      await api.update(todo.id, { completed: !todo.completed });
    } catch {
      setTodos(prev => prev.map(t => t.id === todo.id ? { ...t, completed: todo.completed } : t));
      setError("שגיאה בעדכון המשימה.");
    }
  };

  // מחיקת משימה
  const deleteTodo = async (id) => {
    setError(null); // תיקון באג 3
    const backup = todos.find(t => t.id === id);
    setTodos(prev => prev.filter(t => t.id !== id));
    try {
      await api.delete(id);
    } catch {
      setTodos(prev => sortByDate([...prev, backup])); // תיקון באג 5
      setError("שגיאה במחיקת המשימה.");
    }
  };

  // התחלת עריכה
  const startEdit = (todo) => {
    savingRef.current = false;
    setEditingId(todo.id);
    setEditText(todo.text);
  };

  // שמירת עריכה — תיקון באג 6: guard מניעת כפילות
  const saveEdit = async (todo) => {
    if (savingRef.current) return;
    savingRef.current = true;
    const trimmed = editText.trim();
    setEditingId(null);
    if (!trimmed || trimmed === todo.text) { savingRef.current = false; return; }
    setError(null); // תיקון באג 3
    setTodos(prev => prev.map(t => t.id === todo.id ? { ...t, text: trimmed } : t));
    try {
      await api.update(todo.id, { text: trimmed });
    } catch {
      setTodos(prev => prev.map(t => t.id === todo.id ? { ...t, text: todo.text } : t));
      setError("שגיאה בעדכון הטקסט.");
    }
    savingRef.current = false;
  };

  // ניקוי משימות שהושלמו — תיקון באג 4
  const clearCompleted = async () => {
    setError(null);
    const completed = todos.filter(t => t.completed);
    setTodos(prev => prev.filter(t => !t.completed));
    try {
      await Promise.all(completed.map(t => api.delete(t.id)));
    } catch {
      setTodos(prev => sortByDate([...prev, ...completed])); // תיקון באג 4
      setError("שגיאה בניקוי המשימות.");
    }
  };

  // פילטור
  const filtered = todos.filter(t => {
    if (filter === "פעיל")   return !t.completed;
    if (filter === "הושלם") return t.completed;
    return true;
  });

  const activeCount = todos.filter(t => !t.completed).length;

  // ── רינדור ────────────────────────────────────────────────────────────────
  return (
    <div style={{
      minHeight: "100vh",
      background: "#0f0f13",
      fontFamily: "'Georgia', 'Times New Roman', serif",
      display: "flex", flexDirection: "column", alignItems: "center",
      padding: "60px 20px 40px",
      direction: "rtl",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&family=DM+Mono:wght@300;400&display=swap');
        * { box-sizing: border-box; }
        ::selection { background: #fbbf24; color: #0f0f13; }
        .todo-item:hover .delete-btn { opacity: 1; }
        .delete-btn { opacity: 0; transition: opacity 0.15s; }
        .check-circle {
          width: 22px; height: 22px; border-radius: 50%;
          border: 1.5px solid #444; cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0; transition: border-color 0.15s, background 0.15s;
        }
        .check-circle:hover { border-color: #fbbf24; }
        .check-circle.done { border-color: #6ee7b7; background: #6ee7b7; }
        .filter-btn {
          background: none; border: none;
          font-family: 'DM Mono', monospace;
          font-size: 11px; letter-spacing: 0.05em;
          cursor: pointer; padding: 4px 12px;
          border-radius: 20px; transition: all 0.15s;
        }
        .filter-btn.active { background: #fbbf24; color: #0f0f13; }
        .filter-btn:not(.active) { color: #555; }
        .filter-btn:not(.active):hover { color: #aaa; }
        .priority-pill {
          font-size: 9px; letter-spacing: 0.08em;
          font-family: 'DM Mono', monospace;
          padding: 2px 7px; border-radius: 20px;
        }
        .add-btn {
          background: #fbbf24; color: #0f0f13; border: none; cursor: pointer;
          font-family: 'DM Mono', monospace; font-size: 13px;
          padding: 0 20px; border-radius: 6px 0 0 6px;
          letter-spacing: 0.05em; transition: background 0.15s;
        }
        .add-btn:hover { background: #f59e0b; }
        input, select {
          background: #18181f; border: 1px solid #2a2a35;
          color: #e0e0e0; outline: none;
          font-family: 'DM Mono', monospace; transition: border-color 0.15s;
        }
        input:focus, select:focus { border-color: #fbbf24; }
      `}</style>

      {/* כותרת */}
      <div style={{ width: "100%", maxWidth: 560, marginBottom: 40 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <h1 style={{
            fontFamily: "'Playfair Display', Georgia, serif",
            fontSize: "clamp(36px, 6vw, 52px)", fontWeight: 700,
            color: "#f5f0e8", margin: 0, letterSpacing: "-0.02em", lineHeight: 1,
          }}>משימות</h1>
          <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 13, color: "#fbbf24" }}>
            {loading ? "טוען…" : `${activeCount} נותרו`}
          </span>
          {/* נקודת סטטוס חיבור */}
          <span title={error ? error : "מחובר ל-Supabase"} style={{
            marginRight: "auto", width: 8, height: 8, borderRadius: "50%",
            background: error ? "#f87171" : loading ? "#fbbf24" : "#6ee7b7",
            flexShrink: 0, alignSelf: "center",
          }} />
        </div>
        <div style={{
          height: 1,
          background: "linear-gradient(270deg, #fbbf24 0%, transparent 60%)",
          marginTop: 14, opacity: 0.4,
        }} />
        {error && (
          <div style={{
            marginTop: 10, padding: "8px 12px", borderRadius: 6,
            background: "#f8717120", border: "1px solid #f8717140",
            fontFamily: "'DM Mono', monospace", fontSize: 11,
            color: "#f87171", letterSpacing: "0.04em",
          }}>
            ⚠ {error}
          </div>
        )}
      </div>

      {/* שדה הוספה */}
      <div style={{ width: "100%", maxWidth: 560, marginBottom: 28 }}>
        <div style={{ display: "flex" }}>
          <button className="add-btn" onClick={addTodo}>הוסף</button>
          <select
            value={priority}
            onChange={e => setPriority(e.target.value)}
            style={{
              padding: "11px 10px", fontSize: 12,
              borderLeft: "none", borderRight: "none",
              cursor: "pointer", color: PRIORITIES[priority].color,
            }}
          >
            {Object.entries(PRIORITIES).map(([key, val]) => (
              <option key={key} value={key}>{val.label}</option>
            ))}
          </select>
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && addTodo()}
            placeholder="הוסף משימה חדשה…"
            maxLength={500}
            style={{
              flex: 1, padding: "11px 16px", fontSize: 14,
              borderRadius: "0 6px 6px 0", borderLeft: "none",
            }}
          />
        </div>
      </div>

      {/* פילטרים */}
      <div style={{ width: "100%", maxWidth: 560, display: "flex", gap: 4, marginBottom: 20 }}>
        {FILTERS.map(f => (
          <button key={f} className={`filter-btn${filter === f ? " active" : ""}`} onClick={() => setFilter(f)}>{f}</button>
        ))}
        {todos.some(t => t.completed) && (
          <button
            onClick={clearCompleted}
            style={{
              marginRight: "auto", background: "none", border: "none",
              color: "#444", cursor: "pointer",
              fontFamily: "'DM Mono', monospace", fontSize: 11,
              textDecoration: "underline", transition: "color 0.15s",
            }}
            onMouseEnter={e => e.target.style.color = "#f87171"}
            onMouseLeave={e => e.target.style.color = "#444"}
          >נקה הושלמו</button>
        )}
      </div>

      {/* רשימת משימות */}
      <div style={{ width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: 8 }}>
        {loading && (
          <div style={{ textAlign: "center", color: "#333", fontFamily: "'DM Mono', monospace", fontSize: 13, padding: "40px 0" }}>
            טוען מ-Supabase…
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div style={{ textAlign: "center", color: "#333", fontFamily: "'DM Mono', monospace", fontSize: 13, padding: "40px 0" }}>
            {filter === "הושלם" ? "אין משימות שהושלמו." : "אין משימות. הכל נקי!"}
          </div>
        )}
        {filtered.map(todo => (
          <div key={todo.id} className="todo-item" style={{
            display: "flex", alignItems: "center", gap: 14,
            background: "#16161e", border: "1px solid #22222c",
            borderRadius: 8, padding: "13px 16px",
            opacity: todo.completed ? 0.5 : 1,
            transition: "opacity 0.2s",
          }}>
            {/* כפתור מחיקה */}
            <button
              className="delete-btn"
              onClick={() => deleteTodo(todo.id)}
              style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", padding: "2px 4px", fontSize: 16, lineHeight: 1 }}
            >×</button>

            {/* תג עדיפות */}
            <span className="priority-pill" style={{
              background: PRIORITIES[todo.priority]?.color + "18",
              color: PRIORITIES[todo.priority]?.color,
              border: `1px solid ${PRIORITIES[todo.priority]?.color}40`,
            }}>{PRIORITIES[todo.priority]?.label}</span>

            {/* טקסט */}
            <div style={{ flex: 1, minWidth: 0 }}>
              {editingId === todo.id ? (
                <input
                  autoFocus
                  value={editText}
                  onChange={e => setEditText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") saveEdit(todo);
                    if (e.key === "Escape") { savingRef.current = true; setEditingId(null); }
                  }}
                  onBlur={() => saveEdit(todo)}
                  maxLength={500}
                  style={{ width: "100%", padding: "2px 6px", fontSize: 14, borderRadius: 4 }}
                />
              ) : (
                <span
                  onDoubleClick={() => startEdit(todo)}
                  title="לחץ פעמיים לעריכה"
                  style={{
                    fontFamily: "'DM Mono', monospace", fontSize: 14, color: "#d0d0d0",
                    textDecoration: todo.completed ? "line-through" : "none",
                    cursor: "text", display: "block",
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                  }}
                >{todo.text}</span>
              )}
            </div>

            {/* צ'קבוקס */}
            <div className={`check-circle${todo.completed ? " done" : ""}`} onClick={() => toggleTodo(todo)}>
              {todo.completed && (
                <svg width="11" height="9" viewBox="0 0 11 9" fill="none">
                  <path d="M1 4L4 7.5L10 1" stroke="#0f0f13" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </div>
          </div>
        ))}
      </div>

      <div style={{
        marginTop: 32, color: "#2a2a35",
        fontFamily: "'DM Mono', monospace", fontSize: 11,
        letterSpacing: "0.08em", textAlign: "center",
      }}>
        לחץ פעמיים לעריכה · השינויים נשמרים ב-Supabase
      </div>
    </div>
  );
}
