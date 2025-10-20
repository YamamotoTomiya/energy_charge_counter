// App.js（人ごとの借金可視化つき・純JS版）
import React, { useEffect, useMemo, useState } from "react";

function fmtJPY(n) {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(n);
}

// ---- 設定 ----
const DEFAULT_PRICE = 160;

// ---- LocalStorage keys ----
const LS_APP = "yen160-counter-state-v2"; // 単価など
const LS_PEOPLE = "yen160-counter-people-v2"; // 人リスト

// ---- ユーティリティ ----
function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function uid() {
  return Math.random().toString(36).slice(2, 10);
}

// ---- 状態の読み書き ----
function readAppState() {
  try {
    const raw = localStorage.getItem(LS_APP);
    if (!raw) return { price: DEFAULT_PRICE, selectedPersonId: "" };
    const parsed = JSON.parse(raw);
    return {
      price: typeof parsed?.price === "number" ? parsed.price : DEFAULT_PRICE,
      selectedPersonId:
        typeof parsed?.selectedPersonId === "string"
          ? parsed.selectedPersonId
          : "",
    };
  } catch {
    return { price: DEFAULT_PRICE, selectedPersonId: "" };
  }
}
function writeAppState(s) {
  try {
    localStorage.setItem(LS_APP, JSON.stringify(s));
  } catch {}
}
function readPeople() {
  try {
    const raw = localStorage.getItem(LS_PEOPLE);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) return arr;
  } catch {}
  return [];
}
function writePeople(arr) {
  try {
    localStorage.setItem(LS_PEOPLE, JSON.stringify(arr));
  } catch {}
}

// ---- メイン ----
export default function App() {
  const [price, setPrice] = useState(DEFAULT_PRICE);
  const [people, setPeople] = useState([]); // {id, name, count, history:[{id,date,delta,note?}]}
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [newPersonName, setNewPersonName] = useState("");

  // 初期読み込み
  useEffect(() => {
    const a = readAppState();
    const p = readPeople();
    setPrice(a.price);
    setPeople(p);
    setSelectedPersonId(a.selectedPersonId || p[0]?.id || "");
  }, []);

  // 永続化
  useEffect(() => {
    writeAppState({ price, selectedPersonId });
  }, [price, selectedPersonId]);
  useEffect(() => {
    writePeople(people);
  }, [people]);

  // 選択中の人
  const active = useMemo(
    () => people.find((x) => x.id === selectedPersonId) || null,
    [people, selectedPersonId]
  );

  // 全体合計
  const totals = useMemo(() => {
    const totalCount = people.reduce((s, p) => s + (p.count || 0), 0);
    const totalDebt = totalCount * price;
    return { totalCount, totalDebt };
  }, [people, price]);

  // キーボードショートカット（選択中の人に適用）
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || !active) return;
      if (e.key === "+" || e.key === "=") addDelta(active.id, 1);
      if (e.key === "-") addDelta(active.id, -1);
      if (e.key && e.key.toLowerCase() === "r") resetPerson(active.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]); // activeが変わるたび付け直し

  // ---- 操作系 ----
  function addPerson() {
    const name = newPersonName.trim();
    if (!name) return;
    const id = uid();
    const newP = { id, name, count: 0, history: [] };
    const next = [...people, newP];
    setPeople(next);
    setSelectedPersonId(id);
    setNewPersonName("");
  }

  function removePerson(id) {
    const next = people.filter((p) => p.id !== id);
    setPeople(next);
    if (selectedPersonId === id) {
      setSelectedPersonId(next[0]?.id || "");
    }
  }

  function addDelta(id, delta) {
    setPeople((curr) =>
      curr.map((p) => {
        if (p.id !== id) return p;
        const nextCount = Math.max(0, (p.count || 0) + delta);
        const entry = { id: uid(), date: todayISO(), delta };
        return {
          ...p,
          count: nextCount,
          history: [...(p.history || []), entry],
        };
      })
    );
  }

  function resetPerson(id) {
    setPeople((curr) =>
      curr.map((p) => {
        if (p.id !== id) return p;
        if (!p.count) return p;
        // リセットも履歴に記録（マイナスで相殺）
        const entry = { id: uid(), date: todayISO(), delta: -p.count };
        return { ...p, count: 0, history: [...(p.history || []), entry] };
      })
    );
  }

  function clearAll() {
    // 単価/人/履歴すべて初期化
    setPrice(DEFAULT_PRICE);
    setPeople([]);
    setSelectedPersonId("");
    try {
      localStorage.removeItem(LS_APP);
      localStorage.removeItem(LS_PEOPLE);
    } catch {}
  }

  async function copySummary() {
    const lines = [];
    lines.push(
      `単価: ${fmtJPY(price)} / 全体: ${totals.totalCount}個 = ${fmtJPY(
        totals.totalDebt
      )}`
    );
    for (const p of people) {
      const debt = p.count * price;
      lines.push(`${p.name}: ${p.count}個 = ${fmtJPY(debt)}`);
    }
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      alert("集計をコピーしました ✨\n\n" + text);
    } catch {
      alert(text);
    }
  }

  // ---- UI ----
  const card = {
    border: "1px solid #e2e8f0",
    borderRadius: 16,
    padding: 16,
    background: "#fff",
  };
  const btn = {
    height: 40,
    borderRadius: 12,
    padding: "0 12px",
    border: "1px solid #e2e8f0",
    background: "#fff",
    cursor: "pointer",
  };
  const btnPrimary = {
    ...btn,
    background: "#0f172a",
    color: "#fff",
    border: "none",
  };
  const input = {
    height: 40,
    borderRadius: 12,
    padding: "0 12px",
    border: "1px solid #e2e8f0",
    width: "100%",
  };
  const small = { fontSize: 12, color: "#64748b" };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(to bottom, #f8fafc, #ffffff)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div style={{ width: "100%", maxWidth: 920 }}>
        {/* ヘッダー */}
        <div
          style={{
            ...card,
            boxShadow: "0 10px 30px rgba(2,6,23,0.08)",
            marginBottom: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <h1 style={{ fontSize: 28, fontWeight: 800 }}>
              ウィダーカウンター（人別・履歴つき）
            </h1>
            <div style={small}>
              ショートカット: 選択中の人に [+] / [-] / [R]
            </div>
          </div>
        </div>

        {/* 上段：単価 & 全体サマリ */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
            marginBottom: 16,
          }}
        >
          <div style={card}>
            <div style={small}>単価（円）</div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <input
                type="number"
                min={0}
                step={10}
                value={price}
                onChange={(e) =>
                  setPrice(Math.max(0, Math.floor(Number(e.target.value || 0))))
                }
                style={input}
              />
              <button style={btn} onClick={() => setPrice(DEFAULT_PRICE)}>
                160に戻す
              </button>
            </div>
          </div>

          <div style={{ ...card }}>
            <div style={small}>全体合計</div>
            <div
              style={{
                display: "flex",
                gap: 24,
                alignItems: "baseline",
                marginTop: 8,
              }}
            >
              <div>
                <div style={small}>総個数</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>
                  {totals.totalCount} 個
                </div>
              </div>
              <div>
                <div style={small}>総借金</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>
                  {fmtJPY(totals.totalDebt)}
                </div>
              </div>
            </div>
            <div
              style={{
                marginTop: 12,
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <button style={btn} onClick={copySummary}>
                集計をコピー
              </button>
              <button
                style={{
                  ...btn,
                  background: "#dc2626",
                  color: "#fff",
                  border: "none",
                }}
                onClick={clearAll}
              >
                全消去（単価/人/履歴）
              </button>
            </div>
          </div>
        </div>

        {/* 人の管理 */}
        <div style={{ ...card, marginBottom: 16 }}>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              marginBottom: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={small}>人を追加</div>
            <input
              placeholder="例）Aさん"
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              style={input}
            />
            <button style={btnPrimary} onClick={addPerson}>
              追加
            </button>
          </div>

          {people.length > 0 ? (
            <>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  marginBottom: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={small}>選択中の人</div>
                <select
                  value={selectedPersonId}
                  onChange={(e) => setSelectedPersonId(e.target.value)}
                  style={{ ...input, width: 260 }}
                >
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {active && <div style={small}>（ショートカット対象）</div>}
              </div>

              {/* 人リスト */}
              <div
                style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}
              >
                {people.map((p) => {
                  const debt = p.count * price;
                  return (
                    <div
                      key={p.id}
                      style={{
                        ...card,
                        borderColor:
                          selectedPersonId === p.id ? "#0ea5e9" : "#e2e8f0",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                            flexWrap: "wrap",
                          }}
                        >
                          <strong style={{ fontSize: 18 }}>{p.name}</strong>
                          <span style={small}>
                            合計: {p.count}個 / 借金: {fmtJPY(debt)}
                          </span>
                        </div>
                        <div
                          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
                        >
                          <button
                            style={btn}
                            onClick={() => addDelta(p.id, -10)}
                          >
                            −10
                          </button>
                          <button
                            style={btn}
                            onClick={() => addDelta(p.id, -1)}
                          >
                            −1
                          </button>
                          <button
                            style={btn}
                            onClick={() => addDelta(p.id, +1)}
                          >
                            ＋1
                          </button>
                          <button
                            style={btn}
                            onClick={() => addDelta(p.id, +10)}
                          >
                            ＋10
                          </button>
                          <button style={btn} onClick={() => resetPerson(p.id)}>
                            0にリセット
                          </button>
                          <button
                            style={{
                              ...btn,
                              borderColor: "#fca5a5",
                              color: "#b91c1c",
                            }}
                            onClick={() => removePerson(p.id)}
                          >
                            削除
                          </button>
                        </div>
                      </div>

                      {/* 簡易履歴（直近10件） */}
                      {p.history && p.history.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <div style={small}>
                            履歴（最新10件・日付 / 変化量）
                          </div>
                          <ul
                            style={{
                              marginTop: 8,
                              lineHeight: 1.6,
                              maxHeight: 160,
                              overflow: "auto",
                            }}
                          >
                            {p.history
                              .slice()
                              .reverse()
                              .slice(0, 10)
                              .map((h) => (
                                <li key={h.id}>
                                  <code
                                    style={{
                                      background: "#f8fafc",
                                      padding: "2px 6px",
                                      borderRadius: 6,
                                      border: "1px solid #e2e8f0",
                                    }}
                                  >
                                    {h.date} /{" "}
                                    {h.delta > 0 ? `+${h.delta}` : h.delta}
                                  </code>
                                </li>
                              ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div style={small}>
              まだ人がいません。上の入力欄から追加してください。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
