(() => {
  const script = document.currentScript;
  const origin = script?.src ? new URL(script.src).origin : window.location.origin;
  const chatUrl = script?.dataset?.api || `${origin}/api/chat`;
  const leadUrl = script?.dataset?.leadApi || `${origin}/api/lead`;
  const brand = script?.dataset?.brand || "Northline Support";

  const style = document.createElement("style");
  style.textContent = `
    .nl-btn {
      position: fixed; right: 20px; bottom: 20px; z-index: 999999;
      background: #111; color: #fff; border: 0; border-radius: 999px;
      padding: 12px 18px; font: 600 14px/1 system-ui, sans-serif; cursor: pointer;
      box-shadow: 0 10px 25px rgba(0,0,0,.22);
    }
    .nl-box {
      position: fixed; right: 20px; bottom: 74px; z-index: 999999;
      width: 356px; max-width: calc(100vw - 32px); height: 470px;
      background: #fff; color: #111; border: 1px solid #e5e7eb; border-radius: 14px;
      display: none; flex-direction: column; overflow: hidden;
      box-shadow: 0 18px 45px rgba(0,0,0,.24); font: 14px/1.45 system-ui, sans-serif;
    }
    .nl-box.open { display: flex; }
    .nl-head {
      padding: 12px 14px; background: #111; color: #fff; font-weight: 600;
      display: flex; align-items: center; justify-content: space-between;
    }
    .nl-lead-toggle {
      background: transparent; color: #e5e7eb; border: 1px solid rgba(255,255,255,.25);
      border-radius: 999px; padding: 4px 10px; font-size: 12px; cursor: pointer;
    }
    .nl-msgs {
      flex: 1; padding: 12px; overflow-y: auto; display: flex;
      flex-direction: column; gap: 8px;
    }
    .nl-msg {
      padding: 9px 12px; border-radius: 10px; max-width: 85%;
      word-wrap: break-word; white-space: pre-wrap;
    }
    .nl-user { align-self: flex-end; background: #111; color: #fff; }
    .nl-bot { align-self: flex-start; background: #f3f4f6; color: #111; }
    .nl-lead {
      display: none; flex-direction: column; gap: 8px; padding: 10px 12px;
      border-top: 1px solid #e5e7eb; background: #fafafa;
    }
    .nl-lead.open { display: flex; }
    .nl-lead-row { display: flex; gap: 6px; }
    .nl-lead-input {
      flex: 1; border: 1px solid #d1d5db; border-radius: 8px;
      padding: 8px 10px; font-size: 13px; outline: none; background: #fff;
    }
    .nl-lead-btn {
      border: 0; border-radius: 8px; background: #111; color: #fff;
      padding: 0 12px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .nl-lead-status { font-size: 12px; color: #374151; min-height: 16px; }
    .nl-form { display: flex; border-top: 1px solid #e5e7eb; }
    .nl-input { flex: 1; border: 0; padding: 11px 12px; outline: none; font-size: 14px; }
    .nl-send {
      border: 0; background: #111; color: #fff; padding: 0 14px;
      cursor: pointer; font-weight: 600;
    }
    .nl-send:disabled, .nl-lead-btn:disabled { opacity: 0.6; cursor: not-allowed; }
  `;
  document.head.appendChild(style);

  const btn = document.createElement("button");
  btn.className = "nl-btn";
  btn.type = "button";
  btn.textContent = "Chat";

  const box = document.createElement("div");
  box.className = "nl-box";

  const head = document.createElement("div");
  head.className = "nl-head";

  const title = document.createElement("span");
  title.textContent = brand;

  const leadToggle = document.createElement("button");
  leadToggle.className = "nl-lead-toggle";
  leadToggle.type = "button";
  leadToggle.textContent = "Leave email";

  head.append(title, leadToggle);

  const msgs = document.createElement("div");
  msgs.className = "nl-msgs";

  const welcome = document.createElement("div");
  welcome.className = "nl-msg nl-bot";
  welcome.textContent = "Hi. Ask about sizing, shipping, returns, or pricing.";
  msgs.appendChild(welcome);

  const leadForm = document.createElement("form");
  leadForm.className = "nl-lead";

  const leadRow = document.createElement("div");
  leadRow.className = "nl-lead-row";

  const leadInput = document.createElement("input");
  leadInput.className = "nl-lead-input";
  leadInput.type = "email";
  leadInput.placeholder = "you@example.com";
  leadInput.required = true;

  const leadBtn = document.createElement("button");
  leadBtn.className = "nl-lead-btn";
  leadBtn.type = "submit";
  leadBtn.textContent = "Save";

  const leadStatus = document.createElement("div");
  leadStatus.className = "nl-lead-status";

  leadRow.append(leadInput, leadBtn);
  leadForm.append(leadRow, leadStatus);

  const form = document.createElement("form");
  form.className = "nl-form";

  const input = document.createElement("input");
  input.className = "nl-input";
  input.placeholder = "Type a question...";
  input.required = true;

  const sendBtn = document.createElement("button");
  sendBtn.className = "nl-send";
  sendBtn.type = "submit";
  sendBtn.textContent = "Send";

  form.append(input, sendBtn);
  box.append(head, msgs, leadForm, form);
  document.body.append(btn, box);

  const history = [];
  let lastUserQuestion = "";

  const setMsgContent = (el, text, cls) => {
    el.textContent = "";
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = String(text).split(urlRegex);
    parts.forEach((part) => {
      if (/^https?:\/\//.test(part)) {
        const cleanUrl = part.replace(/[.,!?;:)]+$/, "");
        const trailing = part.slice(cleanUrl.length);

        const a = document.createElement("a");
        a.href = cleanUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = cleanUrl;
        a.style.color = cls.includes("nl-user") ? "#93c5fd" : "#2563eb";
        a.style.textDecoration = "underline";
        el.appendChild(a);

        if (trailing) {
          el.appendChild(document.createTextNode(trailing));
        }
      } else {
        el.appendChild(document.createTextNode(part));
      }
    });
  };

  const addMsg = (text, cls) => {
    const el = document.createElement("div");
    el.className = `nl-msg ${cls}`;
    setMsgContent(el, text, cls);
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  };

  const postChat = async (payload) => {
    const options = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    };
    try {
      return await fetch(chatUrl, options);
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
      return await fetch(chatUrl, options);
    }
  };

  btn.addEventListener("click", () => {
    box.classList.toggle("open");
    if (box.classList.contains("open")) input.focus();
  });

  leadToggle.addEventListener("click", () => {
    leadForm.classList.toggle("open");
    if (leadForm.classList.contains("open")) leadInput.focus();
  });

  leadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = leadInput.value.trim();
    if (!email) return;

    leadBtn.disabled = true;
    leadStatus.textContent = "Saving...";

    const recentContext = history
      .slice(-6)
      .map((m) => `${m.role}: ${m.text}`)
      .join("\n");

    try {
      const res = await fetch(leadUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          note: recentContext || lastUserQuestion,
          pageUrl: window.location.href,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        leadStatus.textContent = data.error || "Could not save email.";
        return;
      }

      leadInput.value = "";
      leadStatus.textContent = "Saved. Our team will follow up.";
      addMsg(`Saved ${email} for follow-up.`, "nl-bot");
    } catch {
      leadStatus.textContent = "Connection error. Try again.";
    } finally {
      leadBtn.disabled = false;
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message) return;

    lastUserQuestion = message;
    addMsg(message, "nl-user");
    input.value = "";
    sendBtn.disabled = true;
    const loading = addMsg("...", "nl-bot");

    try {
      const res = await postChat({ message, history });
      const data = await res.json();

      if (!res.ok || !data.reply) {
        loading.textContent = data.error || "No response.";
        return;
      }

      setMsgContent(loading, data.reply, "nl-bot");
      history.push({ role: "user", text: message }, { role: "model", text: data.reply });

      if (/email|support@/i.test(data.reply)) {
        leadForm.classList.add("open");
      }
    } catch {
      loading.textContent = "Connection error. Please try again.";
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  });
})();