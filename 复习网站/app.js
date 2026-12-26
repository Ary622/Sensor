const STORAGE_KEY = "sensor-review-progress-v1";
const THEME_KEY = "sensor-review-theme";
const LLM_CONFIG_KEY = "sensor-review-llm-config-v1";
const CHAT_HISTORY_KEY = "sensor-review-chat-v1";
const LETTERS = ["A", "B", "C", "D", "E", "F"];
const QUIZ_SOURCE_OPTIONS = [
  { id: "all", label: "全部题目" },
  { id: "bank", label: "题库原题" },
  { id: "ai", label: "AI 拓展题" }
];

const defaultState = {
  route: "chapters",
  chapterId: "ch1",
  read: [],
  mastered: [],
  mistakes: [],
  quizChapter: "all",
  quizSource: "all",
  chapterQuizSource: "all",
  quizCount: 10,
  quizMode: "random",
  selectedQuestions: []
};

let state = loadState();
let quizSession = null;
let cramFilter = "all";
let revealedCram = new Set();
let llmConfig = loadLlmConfig();
let chatMessages = loadChatHistory();
let pendingAiContext = "";
let pendingSelectionText = "";
let chatSending = false;
let chatError = "";
let chatAbortController = null;
let chatRequestVersion = 0;
let restorePositionFrame = 0;

const chapterById = Object.fromEntries(CHAPTERS.map(chapter => [chapter.id, chapter]));
const aiExtraQuestions = typeof AI_EXTRA_QUESTIONS === "undefined" ? [] : AI_EXTRA_QUESTIONS;
const allQuestions = [...QUESTIONS, ...aiExtraQuestions];
const questionById = Object.fromEntries(allQuestions.map(question => [question.id, question]));
const aiExtraByChapter = Object.fromEntries(
  CHAPTERS.map(chapter => [chapter.id, aiExtraQuestions.filter(question => question.chapter === chapter.id)])
);
const AI_EXTRA_TYPE_LABELS = {
  single: "概念单选",
  judge: "判断辨析"
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const loaded = { ...defaultState, ...(saved || {}) };
    const validSources = QUIZ_SOURCE_OPTIONS.map(source => source.id);
    if (!validSources.includes(loaded.quizSource)) {
      loaded.quizSource = defaultState.quizSource;
    }
    if (!validSources.includes(loaded.chapterQuizSource)) {
      loaded.chapterQuizSource = defaultState.chapterQuizSource;
    }
    return loaded;
  } catch (error) {
    return { ...defaultState };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function applyTheme(theme, options = {}) {
  const normalized = theme === "dark" ? "dark" : "light";
  const root = document.documentElement;

  if (options.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("theme-transition");
    clearTimeout(applyTheme.cleanupTimer);
    applyTheme.cleanupTimer = setTimeout(() => root.classList.remove("theme-transition"), 280);
  }

  root.dataset.theme = normalized;
  if (options.persist) {
    try {
      localStorage.setItem(THEME_KEY, normalized);
    } catch (error) {
      // The theme still applies for the current page if storage is unavailable.
    }
  }

  const isDark = normalized === "dark";
  const toggle = document.getElementById("themeToggle");
  const mobileToggle = document.getElementById("mobileThemeToggle");
  if (toggle) {
    toggle.setAttribute("aria-pressed", String(isDark));
    toggle.setAttribute("aria-label", isDark ? "切换为日间模式" : "切换为夜间模式");
  }
  if (mobileToggle) {
    mobileToggle.setAttribute("aria-pressed", String(isDark));
    mobileToggle.setAttribute("aria-label", isDark ? "切换为日间模式" : "切换为夜间模式");
    mobileToggle.textContent = isDark ? "☀" : "☾";
  }
  const icon = document.querySelector(".theme-toggle-icon");
  const label = document.getElementById("themeToggleLabel");
  const copy = document.querySelector(".theme-toggle-copy small");
  if (icon) icon.textContent = isDark ? "☀" : "☾";
  if (label) label.textContent = isDark ? "夜间模式已开启" : "夜间模式";
  if (copy) copy.textContent = isDark ? "点击切回日间" : "降低页面亮度";

  const themeMeta = document.getElementById("themeColorMeta");
  if (themeMeta) themeMeta.content = isDark ? "#0b1416" : "#f6f3ea";
}

function toggleTheme() {
  applyTheme(getTheme() === "dark" ? "light" : "dark", { persist: true, animate: true });
}

function loadLlmConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(LLM_CONFIG_KEY));
    return {
      endpoint: typeof saved?.endpoint === "string" ? saved.endpoint : "",
      apiKey: typeof saved?.apiKey === "string" ? saved.apiKey : "",
      model: typeof saved?.model === "string" ? saved.model : ""
    };
  } catch (error) {
    return { endpoint: "", apiKey: "", model: "" };
  }
}

function saveLlmConfig() {
  localStorage.setItem(LLM_CONFIG_KEY, JSON.stringify(llmConfig));
}

function loadChatHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(CHAT_HISTORY_KEY));
    if (!Array.isArray(saved)) return [];
    return saved
      .filter(message => ["user", "assistant"].includes(message?.role) && typeof message.content === "string")
      .slice(-30);
  } catch (error) {
    return [];
  }
}

function saveChatHistory() {
  try {
    localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(chatMessages.slice(-30)));
  } catch (error) {
    // The conversation still works for the current page if storage is full.
  }
}

function normalizeChatEndpoint(value) {
  const endpoint = value.trim().replace(/\/+$/, "");
  if (!endpoint) return "";
  if (/\/chat\/completions$/i.test(endpoint)) return endpoint;
  if (/\/v1$/i.test(endpoint)) return `${endpoint}/chat/completions`;
  return `${endpoint}/v1/chat/completions`;
}

function isLlmConfigured() {
  return Boolean(llmConfig.endpoint && llmConfig.model);
}

function updateAiConnectionStatus() {
  const status = document.getElementById("aiConnectionStatus");
  const dot = document.getElementById("aiStatusDot");
  if (!status || !dot) return;
  const configured = isLlmConfigured();
  status.textContent = configured ? `已配置 · ${llmConfig.model}` : "尚未配置模型";
  dot.parentElement.classList.toggle("is-ready", configured);
}

function renderAiContext() {
  const tray = document.getElementById("aiContextTray");
  const text = document.getElementById("aiContextText");
  if (!tray || !text) return;
  const hasContext = Boolean(pendingAiContext);
  tray.hidden = !hasContext;
  text.textContent = pendingAiContext;
}

function formatModelText(text) {
  let formatted = escapeText(text);
  formatted = formatted.replace(/```([\s\S]*?)```/g, (_, code) => `<pre>${code.trim()}</pre>`);
  formatted = formatted.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  formatted = formatted.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  formatted = formatted.replace(/\n/g, "<br>");
  return formatted;
}

function renderAiMessage(message) {
  const isUser = message.role === "user";
  const quote = message.context
    ? `<div class="ai-bubble-quote"><strong>划线内容：</strong>${escapeText(message.context)}</div>`
    : "";
  const body = isUser ? escapeText(message.content).replace(/\n/g, "<br>") : formatModelText(message.content);
  return `
    <article class="ai-message ${isUser ? "is-user" : "is-assistant"}">
      <span class="ai-message-label">${isUser ? "你" : "AI 助教"}</span>
      <div class="ai-bubble">
        ${quote}
        <div class="ai-bubble-text">${body}</div>
      </div>
    </article>
  `;
}

function renderAiMessages() {
  const box = document.getElementById("aiMessages");
  if (!box) return;
  const sendButton = document.getElementById("aiSendButton");
  if (sendButton) sendButton.disabled = chatSending;

  if (!chatMessages.length && !chatSending && !chatError) {
    box.innerHTML = `
      <div class="ai-empty">
        <span class="ai-empty-mark">AI</span>
        <h3>把不懂的地方问我</h3>
        <p>可以直接输入问题，也可以在左侧页面划选一段文字，点击“问 AI”带着原文提问。</p>
        <div class="ai-suggestions">
          <button data-ai-suggestion="用一句话解释第 33 题为什么选 C。">解释第 33 题的尺度变换</button>
          <button data-ai-suggestion="对比第 18 题和第 19 题的桥臂系数为什么不同。">对比第 18、19 题组桥</button>
          <button data-ai-suggestion="帮我区分静态特性和动态特性，并给出记忆口诀。">区分静态与动态特性</button>
        </div>
      </div>
    `;
    return;
  }

  const messagesHtml = chatMessages.map(renderAiMessage).join("");
  const typing = chatSending
    ? `<div class="ai-typing" aria-label="模型正在回答"><i></i><i></i><i></i></div>`
    : "";
  const error = chatError
    ? `<div class="ai-error"><strong>请求没有成功：</strong>${escapeText(chatError)}</div>`
    : "";
  box.innerHTML = `${messagesHtml}${typing}${error}`;
  requestAnimationFrame(() => {
    box.scrollTop = box.scrollHeight;
  });
}

function resizeAiInput() {
  const input = document.getElementById("aiInput");
  if (!input) return;
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 130)}px`;
}

function openAiPanel(options = {}) {
  closeMobileMenu();
  document.body.classList.add("chat-is-open");
  const panel = document.getElementById("aiPanel");
  const launcher = document.getElementById("chatOpenButton");
  const navButton = document.getElementById("navAiButton");
  if (panel) {
    panel.inert = false;
    panel.setAttribute("aria-hidden", "false");
  }
  if (launcher) launcher.setAttribute("aria-expanded", "true");
  navButton?.classList.add("is-ai-open");
  updateAiConnectionStatus();
  renderAiContext();
  renderAiMessages();
  if (!isLlmConfigured() && options.openSettings !== false) {
    openAiSettings();
  } else if (options.openSettings === false) {
    document.getElementById("aiSettings").hidden = true;
  }
  if (options.focus !== false) {
    setTimeout(() => document.getElementById("aiInput")?.focus(), 220);
  }
}

function closeAiPanel() {
  document.body.classList.remove("chat-is-open");
  const panel = document.getElementById("aiPanel");
  if (panel) {
    panel.inert = true;
    panel.setAttribute("aria-hidden", "true");
  }
  document.getElementById("chatOpenButton")?.setAttribute("aria-expanded", "false");
  document.getElementById("navAiButton")?.classList.remove("is-ai-open");
}

function openAiSettings(forceOpen = true) {
  const settings = document.getElementById("aiSettings");
  if (!settings) return;
  settings.hidden = forceOpen === true ? false : !settings.hidden;
  document.getElementById("llmEndpoint").value = llmConfig.endpoint;
  document.getElementById("llmApiKey").value = llmConfig.apiKey;
  document.getElementById("llmModel").value = llmConfig.model;
  const keyInput = document.getElementById("llmApiKey");
  keyInput.type = "password";
  document.getElementById("toggleApiKeyVisibility").textContent = "显示";
}

function applyLlmPreset(name) {
  const presets = {
    openai: {
      endpoint: "https://api.openai.com/v1/chat/completions",
      model: "gpt-4o-mini"
    },
    deepseek: {
      endpoint: "https://api.deepseek.com/chat/completions",
      model: "deepseek-chat"
    },
    qwen: {
      endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
      model: "qwen-plus"
    }
  };
  const preset = presets[name];
  if (!preset) return;
  document.getElementById("llmEndpoint").value = preset.endpoint;
  document.getElementById("llmModel").value = preset.model;
  document.getElementById("llmApiKey").focus();
}

function saveLlmSettingsFromForm() {
  const endpointInput = document.getElementById("llmEndpoint");
  const keyInput = document.getElementById("llmApiKey");
  const modelInput = document.getElementById("llmModel");
  const endpoint = normalizeChatEndpoint(endpointInput.value);
  const apiKey = keyInput.value.trim();
  const model = modelInput.value.trim();

  if (!/^https?:\/\//i.test(endpoint)) {
    showToast("请输入以 http:// 或 https:// 开头的 API 地址");
    endpointInput.focus();
    return;
  }
  if (!model) {
    showToast("请输入模型名称");
    modelInput.focus();
    return;
  }

  llmConfig = { endpoint, apiKey, model };
  saveLlmConfig();
  endpointInput.value = endpoint;
  document.getElementById("aiSettings").hidden = true;
  updateAiConnectionStatus();
  showToast(`已保存模型：${model}`);
  document.getElementById("aiInput")?.focus();
}

function clearLlmSettings() {
  if (!window.confirm("确定清除当前浏览器中保存的 API 地址、模型名称和 API Key 吗？")) return;
  llmConfig = { endpoint: "", apiKey: "", model: "" };
  saveLlmConfig();
  document.getElementById("llmEndpoint").value = "";
  document.getElementById("llmApiKey").value = "";
  document.getElementById("llmModel").value = "";
  updateAiConnectionStatus();
  showToast("模型配置已清除");
}

function buildApiMessages() {
  const systemPrompt = [
    "你是一名《传感与测控技术》课程助教。",
    "回答要优先依据用户提供的划线原文和本课程口径，重点解释概念、公式、传感器机理和组桥/信号分析题。",
    "中文回答要清晰、简洁，先给结论再给推导；公式尽量用纯文本或简单 Markdown 表示。",
    "遇到题库题面本身有误时，要明确指出题面问题，不要强行选择错误选项。"
  ].join("");

  const recent = chatMessages.slice(-16).map(message => ({
    role: message.role,
    content: message.role === "user" && message.context
      ? `用户划选的原文：\n${message.context}\n\n用户的问题：\n${message.content}`
      : message.content
  }));
  return [{ role: "system", content: systemPrompt }, ...recent];
}

function extractAssistantContent(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content.map(part => part?.text || part?.content || "").join("").trim();
  }
  return "";
}

async function sendAiMessage() {
  const input = document.getElementById("aiInput");
  const text = input.value.trim();
  if (!text || chatSending) return;
  if (!isLlmConfigured()) {
    openAiSettings();
    showToast("请先填写并保存模型 API");
    return;
  }

  const userMessage = {
    role: "user",
    content: text
  };
  if (pendingAiContext) userMessage.context = pendingAiContext;
  chatMessages.push(userMessage);
  input.value = "";
  resizeAiInput();
  pendingAiContext = "";
  chatError = "";
  chatSending = true;
  renderAiContext();
  renderAiMessages();
  saveChatHistory();

  const version = ++chatRequestVersion;
  const controller = new AbortController();
  chatAbortController = controller;

  try {
    const headers = { "Content-Type": "application/json" };
    if (llmConfig.apiKey) headers.Authorization = `Bearer ${llmConfig.apiKey}`;
    const response = await fetch(llmConfig.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: llmConfig.model,
        messages: buildApiMessages(),
        temperature: 0.2,
        stream: false
      }),
      signal: controller.signal
    });

    const raw = await response.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch (error) {
      data = null;
    }
    if (!response.ok) {
      const detail = data?.error?.message || data?.message || raw.slice(0, 300) || `HTTP ${response.status}`;
      throw new Error(`接口返回 ${response.status}：${detail}`);
    }
    const answer = extractAssistantContent(data);
    if (!answer) throw new Error("接口返回成功，但没有找到 choices[0].message.content。请确认填写的是 Chat Completions 兼容接口。");
    if (version !== chatRequestVersion) return;
    chatMessages.push({ role: "assistant", content: answer });
  } catch (error) {
    if (version !== chatRequestVersion) return;
    if (error.name === "AbortError") {
      chatError = "请求已停止。";
    } else if (error instanceof TypeError) {
      chatError = "无法连接接口。请检查 API 地址、网络，以及服务是否允许浏览器跨域（CORS）。";
    } else {
      chatError = error.message || "未知错误";
    }
  } finally {
    if (version === chatRequestVersion) {
      chatSending = false;
      chatAbortController = null;
      saveChatHistory();
      renderAiMessages();
    }
  }
}

function clearAiConversation() {
  if (chatMessages.length && !window.confirm("确定开始新对话并清空当前聊天记录吗？")) return;
  chatRequestVersion += 1;
  chatAbortController?.abort();
  chatAbortController = null;
  chatSending = false;
  chatMessages = [];
  pendingAiContext = "";
  chatError = "";
  saveChatHistory();
  renderAiContext();
  renderAiMessages();
  showToast("已开始新对话");
}

function hideSelectionAsk() {
  const button = document.getElementById("selectionAskButton");
  if (button) button.hidden = true;
}

function handleTextSelection(event) {
  const source = event?.target instanceof Element ? event.target : null;
  if (source?.closest("#selectionAskButton")) return;
  if (!source || !source.closest("#mainContent")) {
    hideSelectionAsk();
    return;
  }

  setTimeout(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) {
      hideSelectionAsk();
      return;
    }
    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (text.length < 2) {
      hideSelectionAsk();
      return;
    }
    const range = selection.getRangeAt(0);
    const main = document.getElementById("mainContent");
    if (!main.contains(range.commonAncestorContainer)) {
      hideSelectionAsk();
      return;
    }

    pendingSelectionText = text.slice(0, 4000);
    const rect = range.getBoundingClientRect();
    const button = document.getElementById("selectionAskButton");
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - 34, window.innerWidth - 84));
    const top = rect.bottom + 9 < window.innerHeight - 50 ? rect.bottom + 9 : Math.max(8, rect.top - 40);
    button.style.left = `${left}px`;
    button.style.top = `${top}px`;
    button.hidden = false;
  }, 0);
}

function askAiAboutSelection() {
  if (!pendingSelectionText) return;
  pendingAiContext = pendingSelectionText;
  hideSelectionAsk();
  openAiPanel({ openSettings: false, focus: true });
  renderAiContext();
  showToast("已引用划线内容，请输入问题");
}

function initAiChat() {
  updateAiConnectionStatus();
  renderAiContext();
  renderAiMessages();

  document.getElementById("navAiButton")?.addEventListener("click", () => openAiPanel());
  document.getElementById("chatOpenButton")?.addEventListener("click", () => openAiPanel());
  document.getElementById("aiCloseButton")?.addEventListener("click", closeAiPanel);
  document.getElementById("aiNewChatButton")?.addEventListener("click", clearAiConversation);
  document.getElementById("aiSettingsButton")?.addEventListener("click", () => openAiSettings(false));
  document.getElementById("aiSettingsDoneButton")?.addEventListener("click", () => {
    document.getElementById("aiSettings").hidden = true;
    document.getElementById("aiInput")?.focus();
  });
  document.querySelectorAll("[data-llm-preset]").forEach(button => {
    button.addEventListener("click", () => applyLlmPreset(button.dataset.llmPreset));
  });
  document.getElementById("saveLlmSettings")?.addEventListener("click", saveLlmSettingsFromForm);
  document.getElementById("clearLlmSettings")?.addEventListener("click", clearLlmSettings);
  document.getElementById("toggleApiKeyVisibility")?.addEventListener("click", event => {
    const keyInput = document.getElementById("llmApiKey");
    const show = keyInput.type === "password";
    keyInput.type = show ? "text" : "password";
    event.currentTarget.textContent = show ? "隐藏" : "显示";
  });
  document.getElementById("removeAiContext")?.addEventListener("click", () => {
    pendingAiContext = "";
    renderAiContext();
  });
  document.getElementById("aiComposerForm")?.addEventListener("submit", event => {
    event.preventDefault();
    sendAiMessage();
  });
  document.getElementById("aiInput")?.addEventListener("input", resizeAiInput);
  document.getElementById("aiInput")?.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendAiMessage();
    }
  });
  document.getElementById("aiMessages")?.addEventListener("click", event => {
    const suggestion = event.target.closest("[data-ai-suggestion]");
    if (!suggestion) return;
    const input = document.getElementById("aiInput");
    input.value = suggestion.dataset.aiSuggestion;
    resizeAiInput();
    sendAiMessage();
  });

  document.getElementById("selectionAskButton")?.addEventListener("pointerdown", event => event.preventDefault());
  document.getElementById("selectionAskButton")?.addEventListener("click", askAiAboutSelection);
  document.addEventListener("mouseup", handleTextSelection);
  document.addEventListener("touchend", handleTextSelection);
  document.addEventListener("keyup", event => {
    if (event.shiftKey || event.key === "Shift") handleTextSelection(event);
  });
  window.addEventListener("scroll", hideSelectionAsk, { passive: true });
}

function questionStatus(question) {
  if (state.mistakes.includes(question.id)) return "mistake";
  if (state.mastered.includes(question.id)) return "mastered";
  return "new";
}

function isGradeableQuestion(question) {
  return Array.isArray(question?.accepted) && question.accepted.length > 0;
}

function isAiQuestion(question) {
  return question?.source === "AI 拓展" || question?.source === "AI 生成";
}

function questionSourceLabel(question) {
  return isAiQuestion(question) ? "AI 生成" : question.source;
}

function chapterQuestions(chapterId) {
  return QUESTIONS.filter(question => question.chapter === chapterId);
}

function quizQuestionsForChapter(chapterId = null) {
  return allQuestions.filter(question => !chapterId || question.chapter === chapterId);
}

function gradeableQuestions(chapterId = null) {
  return quizQuestionsForChapter(chapterId).filter(isGradeableQuestion);
}

function masteredCount(chapterId = null) {
  return allQuestions.filter(
    question => state.mastered.includes(question.id) && (!chapterId || question.chapter === chapterId)
  ).length;
}

function chapterIsMastered(chapterId) {
  const list = gradeableQuestions(chapterId);
  return list.length > 0 && list.every(question => state.mastered.includes(question.id));
}

function chapterProgress(chapterId) {
  const list = gradeableQuestions(chapterId);
  const mastered = masteredCount(chapterId);
  const readBonus = state.read.includes(chapterId) ? 0.15 : 0;
  return Math.min(100, Math.round((mastered / list.length + readBonus * (1 - mastered / list.length)) * 100));
}

function overallProgress() {
  return Math.round((masteredCount() / gradeableQuestions().length) * 100);
}

function escapeText(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("is-visible"), 2200);
}

function setActiveNav(route) {
  const normalized = route === "chapter" ? "chapters" : route;
  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("is-active", button.dataset.route === normalized);
  });
}

function closeMobileMenu() {
  document.getElementById("sidebar")?.classList.remove("is-open");
  document.querySelector(".sidebar").classList.remove("is-open");
  document.getElementById("mobileMenuButton")?.setAttribute("aria-expanded", "false");
}

function navigate(route, options = {}) {
  cancelAnimationFrame(restorePositionFrame);
  state.route = route;
  if (options.chapterId) {
    state.chapterId = options.chapterId;
    state.read = [...new Set([...state.read, options.chapterId])];
  }
  saveState();
  closeMobileMenu();

  const hash = route === "chapter" ? `chapter/${state.chapterId}` : route;
  history.replaceState(null, "", `#${hash}`);

  document.querySelectorAll(".view").forEach(view => view.classList.remove("is-visible", "is-restoring-position"));
  setActiveNav(route);

  if (route === "chapters") {
    document.getElementById("chaptersView").classList.add("is-visible");
    renderHome();
  } else if (route === "chapter") {
    document.getElementById("chapterView").classList.add("is-visible");
    renderChapter(state.chapterId);
  } else if (route === "quiz") {
    document.getElementById("quizView").classList.add("is-visible");
    renderQuiz();
  } else if (route === "mistakes") {
    document.getElementById("mistakesView").classList.add("is-visible");
    renderMistakes();
  } else if (route === "cram") {
    document.getElementById("cramView").classList.add("is-visible");
    renderCram();
  }
  if (options.returnOrigin) {
    restoreOriginPosition(options.returnOrigin);
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function renderSidebar() {
  const shortcuts = document.getElementById("chapterShortcuts");
  shortcuts.innerHTML = CHAPTERS.map(chapter => {
    const mastered = chapterIsMastered(chapter.id);
    const isRead = state.read.includes(chapter.id);
    const className = mastered ? "is-mastered" : isRead ? "is-read" : "";
    return `
      <button class="chapter-shortcut ${className}" data-chapter="${chapter.id}">
        <span class="shortcut-number">${chapter.number}</span>
        <span class="shortcut-name">${chapter.shortName}</span>
        <span class="shortcut-state" aria-hidden="true"></span>
      </button>
    `;
  }).join("");

  shortcuts.querySelectorAll(".chapter-shortcut").forEach(button => {
    button.addEventListener("click", () => navigate("chapter", { chapterId: button.dataset.chapter }));
  });

  const badge = document.getElementById("mistakeBadge");
  badge.textContent = state.mistakes.length;
  badge.hidden = state.mistakes.length === 0;
}

function renderHome() {
  renderSidebar();
  const progress = overallProgress();
  document.getElementById("homeProgress").textContent = `${progress}%`;
  document.getElementById("homeProgressDial").style.setProperty("--progress", progress);
  document.getElementById("mobileProgress").textContent = `${progress}%`;

  document.getElementById("stageTrack").innerHTML = STAGES.map(stage => `
    <article class="stage-card">
      <span class="stage-index">${stage.number}</span>
      <h3>${stage.title}</h3>
      <p>${stage.description}</p>
      <button class="stage-link" data-stage-start="${stage.chapters[0]}">${stage.range} · 开始</button>
    </article>
  `).join("");
  document.querySelectorAll("[data-stage-start]").forEach(button => {
    button.addEventListener("click", () => navigate("chapter", { chapterId: button.dataset.stageStart }));
  });

  document.getElementById("chapterCards").innerHTML = CHAPTERS.map(chapter => {
    const mastered = chapterIsMastered(chapter.id);
    const isRead = state.read.includes(chapter.id);
    const classes = [isRead ? "is-read" : "", mastered ? "is-mastered" : ""].join(" ");
    const list = chapterQuestions(chapter.id);
    return `
      <article class="chapter-card ${classes}" tabindex="0" role="button" data-open-chapter="${chapter.id}" aria-label="进入${chapter.title}">
        <div class="chapter-card-number">${chapter.number}</div>
        <div>
          <span class="chapter-card-stage">${chapter.stageLabel}</span>
          <h3>${chapter.title}</h3>
          <p>${chapter.description}</p>
          <div class="chapter-topics">${chapter.tags.map(tag => `<span class="topic-chip">${tag}</span>`).join("")}</div>
          <div class="chapter-card-meta">
            <span>${list.length} 道例题</span>
            <span>约 ${chapter.minutes} 分钟</span>
            <span class="chapter-state chapter-state-read"><i></i>${isRead ? "已读" : "未读"}</span>
            <span class="chapter-state chapter-state-master"><i></i>${masteredCount(chapter.id)}/${gradeableQuestions(chapter.id).length} 掌握</span>
          </div>
        </div>
        <span class="chapter-card-arrow" aria-hidden="true">→</span>
      </article>
    `;
  }).join("");

  document.querySelectorAll("[data-open-chapter]").forEach(card => {
    const open = () => navigate("chapter", { chapterId: card.dataset.openChapter });
    card.addEventListener("click", open);
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
  });
}

function renderInlineExample(question) {
  const options = question.options.map((option, index) => {
    const correct = question.accepted.includes(index);
    return `
      <div class="option-row ${correct ? "is-answer" : ""}">
        <span class="option-letter">${LETTERS[index]}</span>
        <span>${option}</span>
      </div>
    `;
  }).join("");

  return `
    <article class="example-card" data-example="${question.id}">
      <button class="example-summary" aria-expanded="false">
        <span class="example-id">No.${question.id}</span>
        <span class="example-summary-text">${question.stem}</span>
        <span class="example-toggle" aria-hidden="true">＋</span>
      </button>
      <div class="example-body">
        ${question.image ? `<img class="question-image" src="${question.image}" alt="${question.imageAlt}" loading="lazy">` : ""}
        <div class="option-list">${options}</div>
        <p class="answer-line ${question.warning ? "is-warning" : ""}">答案：${question.answerLabel}</p>
        <p class="explanation"><strong>解析：</strong>${question.explanation}</p>
      </div>
    </article>
  `;
}

function renderKnowledgeSection(section, index) {
  const concepts = section.concepts ? `
    <div class="concept-list">
      ${section.concepts.map(item => `
        <div class="concept-item">
          <strong>${item.term}</strong>
          <p>${item.text}</p>
        </div>
      `).join("")}
    </div>
  ` : "";

  const formula = section.formula || section.clueFormula
    ? `<div class="formula-box"><span class="formula">${section.formula || section.clueFormula}</span></div>`
    : "";

  const table = section.table ? `
    <table class="key-table">
      <thead><tr>${section.table.headers.map(header => `<th>${header}</th>`).join("")}</tr></thead>
      <tbody>
        ${section.table.rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}
      </tbody>
    </table>
  ` : "";

  const pitfall = section.pitfall ? `<div class="pitfall-box"><strong>易错点：</strong>${section.pitfall}</div>` : "";
  const clarify = section.clarify ? `<div class="clarify-box"><strong>再辨析：</strong>${section.clarify}</div>` : "";
  const examples = section.questionIds.length ? `
    <div class="inline-examples">
      <div class="inline-examples-label">
        <span>对应例题 · ${section.questionIds.length} 题</span>
        <button data-practice-ids="${section.questionIds.join(",")}">用这组题自测 →</button>
      </div>
      <div class="example-list">
        ${section.questionIds.map(id => renderInlineExample(questionById[id])).join("")}
      </div>
    </div>
  ` : "";

  return `
    <section class="knowledge-section" id="${section.id}">
      <div class="knowledge-heading">
        <span class="knowledge-number">${String(index + 1).padStart(2, "0")}</span>
        <div>
          <h2>${section.title}</h2>
          <p>${section.subtitle}</p>
        </div>
      </div>
      ${concepts}
      ${formula}
      ${table}
      ${pitfall}
      ${clarify}
      ${examples}
    </section>
  `;
}

function renderAiExtraQuestion(question) {
  const typeLabel = AI_EXTRA_TYPE_LABELS[question.type] || "选择题";
  const isJudge = question.type === "judge";
  const options = `
    <div class="option-list ai-extra-options">
      ${question.options.map((option, index) => {
        const correct = question.accepted.includes(index);
        return `
          <div class="option-row ${correct ? "is-answer" : ""}">
            <span class="option-letter">${isJudge ? (index === 0 ? "对" : "错") : LETTERS[index]}</span>
            <span>${escapeText(option)}</span>
          </div>
        `;
      }).join("")}
    </div>
  `;

  return `
    <article class="ai-extra-card is-ai-generated" data-ai-extra="${question.id}">
      <button class="ai-extra-summary" aria-expanded="false">
        <span class="ai-extra-type is-${question.type}">${typeLabel}</span>
        <span class="ai-extra-summary-text">${escapeText(question.stem)}</span>
        <span class="ai-extra-toggle" aria-hidden="true">＋</span>
      </button>
      <div class="ai-extra-body">
        <div class="ai-extra-meta">
          <span>考点</span>
          <strong>${escapeText(question.topic)}</strong>
        </div>
        <p class="ai-extra-stem">${escapeText(question.stem)}</p>
        ${options}
        <div class="ai-extra-answer">
          <span>参考答案</span>
          <strong>${escapeText(question.answerLabel)}</strong>
        </div>
        <p class="ai-extra-explanation"><strong>解析：</strong>${escapeText(question.explanation)}</p>
      </div>
    </article>
  `;
}

function renderAiExtraSection(chapter) {
  const items = aiExtraByChapter[chapter.id] || [];
  if (!items.length) return "";
  const singleCount = items.filter(question => question.type === "single").length;
  const judgeCount = items.filter(question => question.type === "judge").length;
  return `
    <section class="ai-extra-section" id="ai-extra-${chapter.id}" aria-labelledby="ai-extra-title-${chapter.id}">
      <div class="ai-extra-heading">
        <div>
          <span class="section-kicker">AI 拓展题库</span>
          <h2 id="ai-extra-title-${chapter.id}">换一种问法，再验一遍</h2>
          <p>围绕本章新增 ${singleCount} 道单选题和 ${judgeCount} 道判断题，已逐题复核。可以先展开看答案，也可以直接进入与自测相同的答题流程。</p>
        </div>
        <div class="ai-extra-heading-actions">
          <span class="ai-extra-source">AI 生成 · 已复核</span>
          <button class="small-button" data-practice-ai-extra="${chapter.id}">练本章 ${items.length} 题</button>
          <button class="small-button" id="toggleAiExtra">展开全部答案</button>
        </div>
      </div>
      <div class="ai-extra-list">
        ${items.map(renderAiExtraQuestion).join("")}
      </div>
    </section>
  `;
}

function renderChapter(chapterId) {
  const chapter = chapterById[chapterId] || CHAPTERS[0];
  const list = chapterQuestions(chapter.id);
  const aiExtra = aiExtraByChapter[chapter.id] || [];
  const gradeable = gradeableQuestions(chapter.id);
  const chapterQuizSource = QUIZ_SOURCE_OPTIONS.some(
    source => source.id === state.chapterQuizSource
  )
    ? state.chapterQuizSource
    : "all";
  const chapterSourceCounts = Object.fromEntries(
    QUIZ_SOURCE_OPTIONS.map(source => [
      source.id,
      getQuizPool(chapter.id, null, source.id).length
    ])
  );
  const mastered = masteredCount(chapter.id);
  const progress = chapterProgress(chapter.id);
  const isRead = state.read.includes(chapter.id);
  const isMastered = chapterIsMastered(chapter.id);

  document.getElementById("chapterView").innerHTML = `
    <div class="chapter-layout">
      <div class="chapter-main">
        <header class="chapter-header" data-number="${chapter.number}">
          <div class="breadcrumb">
            <button data-back-home>章节总览</button>
            <span>/</span>
            <span>${chapter.stageLabel}</span>
          </div>
          <h1 id="chapterViewTitle">第 ${Number(chapter.number)} 章　${chapter.title}</h1>
          <p>${chapter.description}</p>
          <div class="chapter-header-meta">
            <span class="meta-pill">${chapter.sections.length} 个知识模块</span>
            <span class="meta-pill">${list.length} 道对应例题</span>
            <span class="meta-pill meta-pill-ai">${aiExtra.length} 道 AI 拓展题</span>
            <span class="meta-pill">预计 ${chapter.minutes} 分钟</span>
          </div>
        </header>

        ${chapter.sections.map(renderKnowledgeSection).join("")}
        ${renderAiExtraSection(chapter)}

        <section class="chapter-summary-final">
          <span class="section-kicker section-kicker-light">本章收口</span>
          <h2>合上书，能说出这几句就过关</h2>
          <div class="final-points">
            ${chapter.finalPoints.map(point => `<span class="final-point">${point}</span>`).join("")}
          </div>
        </section>
      </div>

      <aside class="chapter-aside" aria-label="本章学习工具">
        <div class="aside-card">
          <h4>掌握进度</h4>
          <div class="aside-progress"><span style="width:${progress}%"></span></div>
          <p class="aside-copy">${mastered} / ${gradeable.length} 道可判题已掌握 · 阅读进度 ${isRead ? "已完成" : "进行中"}</p>
        </div>
        <div class="aside-card">
          <h4>本节目录</h4>
          <div class="toc-list">
            ${chapter.sections.map(section => `<button class="toc-button" data-toc="${section.id}">${section.title}</button>`).join("")}
            ${aiExtra.length ? `<button class="toc-button toc-button-ai" data-toc="ai-extra-${chapter.id}">AI 拓展题</button>` : ""}
          </div>
        </div>
        <div class="chapter-tools">
          <button class="small-button ${isRead ? "is-done" : ""}" id="toggleRead">${isRead ? "✓ 已读本章" : "标记为已读"}</button>
          <div class="chapter-quiz-control">
            <label class="field-label chapter-quiz-label" for="chapterQuizSource">本章随机自测来源</label>
            <select class="select-input chapter-quiz-select" id="chapterQuizSource">
              ${QUIZ_SOURCE_OPTIONS.map(source => `
                <option value="${source.id}" ${chapterQuizSource === source.id ? "selected" : ""}>
                  ${source.label} · ${chapterSourceCounts[source.id]} 题
                </option>
              `).join("")}
            </select>
            <button class="small-button" id="practiceChapter">开始自测</button>
          </div>
          <button class="small-button" id="printChapter">打印 / 存为 PDF</button>
          ${isMastered ? `<button class="small-button is-done" disabled>✓ 本章已全部掌握</button>` : ""}
        </div>
      </aside>
    </div>
  `;

  bindChapterEvents(chapter);
  renderSidebar();
}

function bindChapterEvents(chapter) {
  const view = document.getElementById("chapterView");
  view.querySelector("[data-back-home]")?.addEventListener("click", () => navigate("chapters"));

  view.querySelectorAll(".example-summary").forEach(button => {
    button.addEventListener("click", () => {
      const card = button.closest(".example-card");
      const open = card.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(open));
    });
  });

  const aiExtraCards = [...view.querySelectorAll(".ai-extra-card")];
  const toggleAiExtra = document.getElementById("toggleAiExtra");
  const updateAiExtraToggle = () => {
    if (!toggleAiExtra) return;
    const allOpen = aiExtraCards.length > 0 && aiExtraCards.every(card => card.classList.contains("is-open"));
    toggleAiExtra.textContent = allOpen ? "收起全部答案" : "展开全部答案";
  };
  view.querySelectorAll(".ai-extra-summary").forEach(button => {
    button.addEventListener("click", () => {
      const card = button.closest(".ai-extra-card");
      const open = card.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(open));
      updateAiExtraToggle();
    });
  });
  toggleAiExtra?.addEventListener("click", () => {
    const open = !aiExtraCards.every(card => card.classList.contains("is-open"));
    aiExtraCards.forEach(card => {
      card.classList.toggle("is-open", open);
      card.querySelector(".ai-extra-summary")?.setAttribute("aria-expanded", String(open));
    });
    updateAiExtraToggle();
  });

  view.querySelectorAll("[data-toc]").forEach(button => {
    button.addEventListener("click", () => {
      document.getElementById(button.dataset.toc)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  view.querySelectorAll("[data-practice-ids]").forEach(button => {
    button.addEventListener("click", () => {
      const ids = button.dataset.practiceIds.split(",").map(Number);
      startQuiz(ids, null, { origin: createQuizOrigin(button) });
      navigate("quiz");
      renderQuiz();
    });
  });

  view.querySelector("[data-practice-ai-extra]")?.addEventListener("click", button => {
    const ids = (aiExtraByChapter[chapter.id] || []).map(question => question.id);
    startQuiz(ids, null, { origin: createQuizOrigin(button.currentTarget) });
    navigate("quiz");
    renderQuiz();
  });

  document.getElementById("toggleRead")?.addEventListener("click", () => {
    if (state.read.includes(chapter.id)) {
      state.read = state.read.filter(id => id !== chapter.id);
      showToast("已取消本章阅读标记");
    } else {
      state.read = [...new Set([...state.read, chapter.id])];
      showToast("本章已标记为已读");
    }
    saveState();
    renderChapter(chapter.id);
  });

  document.getElementById("chapterQuizSource")?.addEventListener("change", event => {
    const source = event.currentTarget.value;
    if (!QUIZ_SOURCE_OPTIONS.some(option => option.id === source)) return;
    state.chapterQuizSource = source;
    saveState();
  });

  document.getElementById("practiceChapter")?.addEventListener("click", () => {
    const source = QUIZ_SOURCE_OPTIONS.some(
      option => option.id === state.chapterQuizSource
    )
      ? state.chapterQuizSource
      : "all";
    const ids = getQuizPool(chapter.id, null, source).map(question => question.id);
    if (!ids.length) {
      showToast("当前来源没有可抽取的题目");
      return;
    }
    startQuiz(ids, null, { origin: createQuizOrigin(document.getElementById("practiceChapter")) });
    navigate("quiz");
    renderQuiz();
  });

  document.getElementById("printChapter")?.addEventListener("click", () => window.print());
}

function matchesQuizSource(question, source = "all") {
  if (source === "bank") return !isAiQuestion(question);
  if (source === "ai") return isAiQuestion(question);
  return true;
}

function getQuizPool(chapter = "all", sourceIds = null, source = "all") {
  let pool = sourceIds ? sourceIds.map(id => questionById[id]).filter(Boolean) : allQuestions;
  if (chapter !== "all") pool = pool.filter(question => question.chapter === chapter);
  return pool
    .filter(question => matchesQuizSource(question, source))
    .filter(isGradeableQuestion);
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const random = Math.floor(Math.random() * (index + 1));
    [result[index], result[random]] = [result[random], result[index]];
  }
  return result;
}

function shuffledOptionOrder(question) {
  const order = question.options.map((_, index) => index);
  if (order.length < 2) return order;
  const shuffled = shuffle(order);
  if (shuffled.every((value, index) => value === index)) {
    return [...shuffled.slice(1), shuffled[0]];
  }
  return shuffled;
}

function createQuizOrigin(trigger = null) {
  const source = trigger instanceof Element
    ? trigger
    : document.activeElement instanceof Element
      ? document.activeElement
      : null;
  const route = ["chapters", "chapter", "quiz", "mistakes", "cram"].includes(state.route)
    ? state.route
    : "chapters";
  const origin = {
    route,
    chapterId: state.chapterId,
    anchorId: "",
    anchorOffset: null,
    scrollY: window.scrollY,
    label: "返回刚才的位置"
  };

  if (route === "chapter") {
    const chapter = chapterById[state.chapterId] || CHAPTERS[0];
    const section = source?.closest(".knowledge-section");
    if (section) {
      const step = section.querySelector(".knowledge-number")?.textContent.trim();
      origin.anchorId = section.id;
      origin.anchorOffset = section.getBoundingClientRect().top;
      origin.label = step
        ? `返回第 ${Number(chapter.number)} 章 · 第 ${Number(step)} 节原位置`
        : `返回第 ${Number(chapter.number)} 章原位置`;
    } else {
      const heading = document.getElementById("chapterViewTitle");
      origin.anchorId = "chapterViewTitle";
      origin.anchorOffset = heading?.getBoundingClientRect().top ?? 0;
      origin.label = `返回第 ${Number(chapter.number)} 章原位置`;
    }
  } else if (route === "quiz") {
    origin.anchorId = source?.id || "startCustomQuiz";
    origin.anchorOffset = source?.getBoundingClientRect().top ?? 0;
    origin.label = "返回自测设置";
  } else if (route === "chapters") {
    origin.anchorId = source?.id || "homeTitle";
    origin.anchorOffset = source?.getBoundingClientRect().top ?? 0;
    origin.label = "返回首页刚才的位置";
  } else if (route === "mistakes") {
    origin.anchorId = source?.id || "mistakesViewTitle";
    origin.anchorOffset = source?.getBoundingClientRect().top ?? 0;
    origin.label = "返回错题回顾刚才的位置";
  } else if (route === "cram") {
    origin.anchorId = source?.id || "cramViewTitle";
    origin.anchorOffset = source?.getBoundingClientRect().top ?? 0;
    origin.label = "返回考前速记刚才的位置";
  }

  return origin;
}

function restoreOriginPosition(origin) {
  const activeView = document.querySelector(".view.is-visible");
  activeView?.classList.add("is-restoring-position");
  const applyPosition = () => {
    const fallbackTop = Number.isFinite(origin?.scrollY) ? origin.scrollY : 0;
    const anchor = origin?.anchorId ? document.getElementById(origin.anchorId) : null;
    if (!anchor) {
      window.scrollTo({ top: fallbackTop, behavior: "instant" });
      return;
    }
    const offset = Number.isFinite(origin.anchorOffset) ? origin.anchorOffset : 0;
    const top = window.scrollY + anchor.getBoundingClientRect().top - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  };
  restorePositionFrame = requestAnimationFrame(() => {
    restorePositionFrame = requestAnimationFrame(applyPosition);
  });
}

function returnToQuizOrigin(origin = null) {
  const target = origin || quizSession?.origin;
  quizSession = null;
  if (!target) {
    renderQuiz();
    return;
  }
  if (target.route === "chapter") {
    navigate("chapter", { chapterId: target.chapterId, returnOrigin: target });
    return;
  }
  if (target.route === "quiz") {
    navigate("quiz", { returnOrigin: target });
    return;
  }
  if (target.route === "mistakes") {
    navigate("mistakes", { returnOrigin: target });
    return;
  }
  if (target.route === "cram") {
    navigate("cram", { returnOrigin: target });
    return;
  }
  navigate("chapters", { returnOrigin: target });
}

function startQuiz(ids = null, count = null, options = {}) {
  const pool = getQuizPool("all", ids);
  if (!pool.length) {
    showToast("当前没有可抽取的题目");
    return;
  }
  const ordered = options.shuffle === false ? pool : shuffle(pool);
  const size = count === null ? ordered.length : Math.min(count, ordered.length);
  const selectedQuestions = ordered.slice(0, size);
  quizSession = {
    ids: selectedQuestions.map(question => question.id),
    optionOrders: Object.fromEntries(
      selectedQuestions.map(question => [question.id, shuffledOptionOrder(question)])
    ),
    index: 0,
    selected: [],
    answered: false,
    score: 0,
    wrongIds: [],
    origin: options.origin || createQuizOrigin(options.trigger)
  };
}

function renderQuestionPicker(chapterFilter, sourceFilter, selectedIds) {
  const selected = new Set(selectedIds);
  const visibleChapters = CHAPTERS.filter(
    chapter => chapterFilter === "all" || chapter.id === chapterFilter
  );

  return visibleChapters.map(chapter => {
    const list = quizQuestionsForChapter(chapter.id)
      .filter(question => matchesQuizSource(question, sourceFilter));
    if (!list.length) return "";
    return `
      <section class="picker-group">
        <div class="picker-group-heading">
          <span>${chapter.number}</span>
          <div>
            <strong>第 ${Number(chapter.number)} 章 · ${chapter.title}</strong>
            <small>${list.length} 道题目，其中 ${list.filter(isGradeableQuestion).length} 道可自测</small>
          </div>
        </div>
        <div class="picker-grid">
          ${list.map(question => {
            const disputed = !isGradeableQuestion(question);
            const isSelected = selected.has(question.id);
            const preview = disputed
              ? "题面有误 · 不参与自动计分"
              : question.stem.length > 32
                ? `${question.stem.slice(0, 32)}…`
                : question.stem;
            const status = state.mistakes.includes(question.id)
              ? "错题"
              : state.mastered.includes(question.id)
                ? "已掌握"
                : "";
            const sourceLabel = isAiQuestion(question)
              ? (question.type === "judge" ? "AI 生成 · 判断" : "AI 生成 · 单选")
              : "原题";
            return `
              <button
                class="question-pick-card ${isAiQuestion(question) ? "is-ai-generated" : ""} ${isSelected ? "is-selected" : ""} ${disputed ? "is-disputed" : ""} ${status === "已掌握" ? "is-mastered" : ""} ${status === "错题" ? "is-mistake" : ""}"
                data-pick-question="${question.id}"
                aria-pressed="${isSelected}"
                ${disputed ? "disabled" : ""}
              >
                <span class="pick-number">No.${String(question.id).padStart(2, "0")}</span>
                <span class="pick-copy">
                  <strong>${question.topic}${status ? `<em>${status}</em>` : ""}</strong>
                  <small>${sourceLabel} · ${escapeText(preview)}</small>
                </span>
                <span class="pick-check" aria-hidden="true">✓</span>
              </button>
            `;
          }).join("")}
        </div>
      </section>
    `;
  }).join("");
}

function renderQuiz() {
  renderSidebar();
  const view = document.getElementById("quizView");
  if (quizSession) {
    renderQuizPlayer();
    return;
  }

  const isManual = state.quizMode === "manual";
  const sourceCounts = Object.fromEntries(
    QUIZ_SOURCE_OPTIONS.map(source => [
      source.id,
      getQuizPool(state.quizChapter, null, source.id).length
    ])
  );
  const selectedIds = [...new Set(state.selectedQuestions)].filter(
    id => isGradeableQuestion(questionById[id])
  );
  if (selectedIds.length !== state.selectedQuestions.length) {
    state.selectedQuestions = selectedIds;
    saveState();
  }

  view.innerHTML = `
    <header class="page-heading">
      <div>
        <span class="section-kicker">主动回忆</span>
        <h1 id="quizViewTitle">自测与选题</h1>
        <p>题库包含工作区原题与带“AI 生成”水印的拓展题。可按章节和题目来源筛选后随机抽题，或逐题勾选混合自测；每轮选项顺序都会重新打乱，选定答案后即时判分，答错自动加入错题本。</p>
      </div>
    </header>
    <div class="quiz-card">
      <section class="quiz-setup">
        <h2>设置这一轮</h2>
        <p>先决定随机抽题还是自选题号，再限定章节与题目来源。</p>
        <span class="field-label">出题方式</span>
        <div class="choice-pills" id="quizModePills">
          <button class="choice-pill ${!isManual ? "is-selected" : ""}" data-quiz-mode="random">随机抽题</button>
          <button class="choice-pill ${isManual ? "is-selected" : ""}" data-quiz-mode="manual">自选题目</button>
        </div>
        <label class="field-label" for="quizChapterSelect">${isManual ? "选题范围" : "出题范围"}</label>
        <select class="select-input" id="quizChapterSelect">
          <option value="all">全部章节混合</option>
          ${CHAPTERS.map(chapter => `<option value="${chapter.id}" ${state.quizChapter === chapter.id ? "selected" : ""}>第 ${Number(chapter.number)} 章 · ${chapter.title}</option>`).join("")}
        </select>
        <span class="field-label" id="quizSourceLabel">题目来源</span>
        <div class="choice-pills" id="quizSourcePills" role="group" aria-labelledby="quizSourceLabel">
          ${QUIZ_SOURCE_OPTIONS.map(source => `
            <button class="choice-pill ${state.quizSource === source.id ? "is-selected" : ""}" data-quiz-source="${source.id}" aria-pressed="${state.quizSource === source.id}">
              ${source.label} · ${sourceCounts[source.id]}
            </button>
          `).join("")}
        </div>
        ${!isManual ? `
          <span class="field-label">题量</span>
          <div class="choice-pills" id="quizCountPills">
            ${[5, 10, 20, "all"].map(count => `<button class="choice-pill ${String(state.quizCount) === String(count) ? "is-selected" : ""}" data-count="${count}">${count === "all" ? "全部" : `${count} 题`}</button>`).join("")}
          </div>
        ` : `
          <div class="picker-toolbar">
            <div>
            <span class="field-label">勾选题目</span>
              <p>已选 <strong id="selectedQuestionCount">${selectedIds.length}</strong> 题</p>
            </div>
            <div class="picker-actions">
              <button class="small-button" id="selectVisibleQuestions">全选本范围</button>
              <button class="small-button" id="clearSelectedQuestions">清空已选</button>
            </div>
          </div>
          <div class="question-picker">
            ${renderQuestionPicker(state.quizChapter, state.quizSource, selectedIds)}
          </div>
          <p class="picker-footnote">切换题目来源不会清空已勾选题目，可先选原题，再切到“AI 拓展题”继续勾选后一起练习。第 30 题按现有题面无正确项，不参与自动计分。</p>
        `}
        <div class="quiz-start-row">
          <button class="button button-primary" id="startCustomQuiz">${isManual ? "练习已选题目" : "开始随机自测"} <span>→</span></button>
          <p class="quiz-note">${isManual ? "按勾选题号顺序练习" : "随机排序，不重复抽题"}</p>
        </div>
      </section>
      <aside class="quiz-side">
        <div class="stat-card"><span>已掌握（原题 + AI）</span><strong>${masteredCount()} / ${gradeableQuestions().length}</strong></div>
        <div class="quiz-tip"><b>怎么选</b>“题目来源”可单独练题库原题或 AI 拓展题；随机抽题按当前章节与来源出题，自选题目时切换来源仍会保留跨来源的勾选。AI 单选题从 No.101 开始，判断题从 No.201 开始。</div>
        <div class="quiz-tip"><b>复核口径</b>第 18 题已更正为 D，第 19 题为 C，第 33 题为 C；第 30 题题面有误，随机自测默认跳过。</div>
      </aside>
    </div>
  `;

  document.querySelectorAll("[data-quiz-mode]").forEach(button => {
    button.addEventListener("click", () => {
      state.quizMode = button.dataset.quizMode;
      saveState();
      renderQuiz();
    });
  });

  const select = document.getElementById("quizChapterSelect");
  select.addEventListener("change", () => {
    state.quizChapter = select.value;
    saveState();
    renderQuiz();
  });
  document.querySelectorAll("[data-quiz-source]").forEach(button => {
    button.addEventListener("click", () => {
      state.quizSource = button.dataset.quizSource;
      saveState();
      renderQuiz();
    });
  });
  document.querySelectorAll(".choice-pill[data-count]").forEach(button => {
    button.addEventListener("click", () => {
      state.quizCount = button.dataset.count === "all" ? "all" : Number(button.dataset.count);
      saveState();
      renderQuiz();
    });
  });

  if (isManual) {
    const updatePickerUi = () => {
      const selectedSet = new Set(state.selectedQuestions);
      document.querySelectorAll("[data-pick-question]").forEach(button => {
        const picked = selectedSet.has(Number(button.dataset.pickQuestion));
        button.classList.toggle("is-selected", picked);
        button.setAttribute("aria-pressed", String(picked));
      });
      const count = document.getElementById("selectedQuestionCount");
      if (count) count.textContent = selectedSet.size;
    };

    document.querySelectorAll("[data-pick-question]:not(:disabled)").forEach(button => {
      button.addEventListener("click", () => {
        const id = Number(button.dataset.pickQuestion);
        if (state.selectedQuestions.includes(id)) {
          state.selectedQuestions = state.selectedQuestions.filter(item => item !== id);
        } else {
          state.selectedQuestions = [...state.selectedQuestions, id];
        }
        saveState();
        updatePickerUi();
      });
    });

    document.getElementById("selectVisibleQuestions")?.addEventListener("click", () => {
      const visibleIds = getQuizPool(
        state.quizChapter,
        null,
        state.quizSource
      ).map(question => question.id);
      state.selectedQuestions = [...new Set([...state.selectedQuestions, ...visibleIds])];
      saveState();
      updatePickerUi();
      showToast(`已选中当前章节与来源的 ${visibleIds.length} 道可判题`);
    });

    document.getElementById("clearSelectedQuestions")?.addEventListener("click", () => {
      state.selectedQuestions = [];
      saveState();
      updatePickerUi();
      showToast("已清空勾选");
    });
  }

  document.getElementById("startCustomQuiz").addEventListener("click", () => {
    const origin = createQuizOrigin(document.getElementById("startCustomQuiz"));
    if (isManual) {
      const ids = state.selectedQuestions.filter(id => isGradeableQuestion(questionById[id]));
      if (!ids.length) {
        showToast("请先勾选至少一道题");
        return;
      }
      startQuiz(ids, null, { shuffle: false, origin });
    } else {
      const pool = getQuizPool(state.quizChapter, null, state.quizSource);
      startQuiz(pool.map(question => question.id), state.quizCount === "all" ? null : state.quizCount, { origin });
    }
    if (quizSession) renderQuizPlayer();
  });
}

function acceptedLetters(question, optionOrder = null) {
  if (question.type === "judge") return question.answerLabel;
  return question.accepted.map(index => {
    const displayIndex = optionOrder ? optionOrder.indexOf(index) : index;
    return LETTERS[displayIndex >= 0 ? displayIndex : index];
  }).join(" / ");
}

function renderQuizPlayer() {
  const view = document.getElementById("quizView");
  if (quizSession.index >= quizSession.ids.length) {
    renderQuizResult();
    return;
  }

  const question = questionById[quizSession.ids[quizSession.index]];
  const selected = quizSession.selected || [];
  const selectedSet = new Set(selected);
  const answered = quizSession.answered;
  const isCorrect = answered
    && selected.length === question.accepted.length
    && selected.every(index => question.accepted.includes(index));
  const progress = Math.round(((quizSession.index + (answered ? 1 : 0)) / quizSession.ids.length) * 100);
  const chapter = chapterById[question.chapter];
  const optionOrder = quizSession.optionOrders?.[question.id]
    || question.options.map((_, index) => index);
  const correctLetters = acceptedLetters(question, optionOrder);
  const typeLabel = question.type === "judge" ? "判断" : "单选";

  const options = optionOrder.map((optionIndex, displayIndex) => {
    let className = "";
    if (answered && question.accepted.includes(optionIndex)) className = "is-correct";
    if (answered && selectedSet.has(optionIndex) && !question.accepted.includes(optionIndex)) className = "is-wrong";
    if (!answered && selectedSet.has(optionIndex)) className = "is-selected";
    return `
      <button class="quiz-option ${className}" data-option="${optionIndex}" ${answered ? "disabled" : ""}>
        <span class="option-letter">${question.type === "judge" ? (optionIndex === 0 ? "对" : "错") : LETTERS[displayIndex]}</span>
        <span>${question.options[optionIndex]}</span>
      </button>
    `;
  }).join("");

  view.innerHTML = `
    <article class="quiz-player ${isAiQuestion(question) ? "is-ai-generated" : ""}">
      <div class="quiz-topline">
        <span>第 ${quizSession.index + 1} / ${quizSession.ids.length} 题 · ${chapter.shortName} · ${typeLabel}</span>
        <button class="text-button" id="exitQuiz" style="color:#687775" title="退出本轮并回到开始自测的位置">退出并返回</button>
      </div>
      <div class="quiz-progress"><span style="width:${progress}%"></span></div>
      <div class="example-id" style="display:inline-grid;margin-bottom:12px">No.${question.id} · ${questionSourceLabel(question)}</div>
      <h2 class="quiz-question" id="quizViewTitle">${question.stem}</h2>
      ${question.image ? `<img class="quiz-image" src="${question.image}" alt="${question.imageAlt}">` : ""}
      <div class="quiz-options">${options}</div>
      ${answered ? `
        <div class="quiz-feedback ${question.warning && !isCorrect ? "is-warning" : ""}">
          <strong>${isCorrect ? "回答正确" : "还差一点"} · 参考答案：${correctLetters}</strong>
          ${question.explanation}
        </div>
      ` : ""}
      <div class="quiz-footer">
        <span class="quiz-score">本轮已答对 ${quizSession.score} 题</span>
        ${answered
          ? `<button class="button button-primary" id="nextQuestion">${quizSession.index === quizSession.ids.length - 1 ? "查看结果" : "下一题"} <span>→</span></button>`
          : `<span class="quiz-score">选择一个答案后查看解析</span>`}
      </div>
    </article>
  `;

  document.getElementById("exitQuiz")?.addEventListener("click", () => {
    returnToQuizOrigin();
  });

  if (!answered) {
    view.querySelectorAll(".quiz-option").forEach(button => {
      button.addEventListener("click", () => answerQuestion([Number(button.dataset.option)]));
    });
  } else {
    document.getElementById("nextQuestion")?.addEventListener("click", () => {
      quizSession.index += 1;
      quizSession.selected = [];
      quizSession.answered = false;
      renderQuizPlayer();
    });
  }
}

function answerQuestion(selectedOptions) {
  if (!quizSession || quizSession.answered) return;
  const question = questionById[quizSession.ids[quizSession.index]];
  const selected = [...new Set(selectedOptions)].filter(index => Number.isInteger(index)).sort((a, b) => a - b);
  if (!selected.length) return;
  const correct = selected.length === question.accepted.length
    && selected.every(index => question.accepted.includes(index));
  quizSession.selected = selected;
  quizSession.answered = true;

  if (correct) {
    quizSession.score += 1;
    state.mastered = [...new Set([...state.mastered, question.id])];
  } else {
    quizSession.wrongIds.push(question.id);
    state.mastered = state.mastered.filter(id => id !== question.id);
    state.mistakes = [...new Set([...state.mistakes, question.id])];
  }
  saveState();
  renderSidebar();
  renderQuizPlayer();
}

function renderQuizResult() {
  const view = document.getElementById("quizView");
  const total = quizSession.ids.length;
  const score = quizSession.score;
  const percent = Math.round((score / total) * 100);
  let title = "这一轮打完底了";
  let copy = "建议把错题逐一展开看解析，再按章节补一次知识点。";
  if (percent >= 90) {
    title = "这一轮很稳";
    copy = "高频结论已经连起来了。可以再做一轮全章节混合，检查记忆是否保持。";
  } else if (percent >= 70) {
    title = "主干已经抓住";
    copy = "再看错题所属章节的“易错点”，第二次正确率会明显更高。";
  } else if (percent < 50) {
    title = "先回到知识点补一轮";
    copy = "别连续盲刷。优先看错题对应的概念、公式和表格，再来做同章题。";
  }

  view.innerHTML = `
    <div class="result-card">
      <span class="result-score">${percent}<small style="font-size:28px">%</small></span>
      <h2 id="quizViewTitle">${title}</h2>
      <p>${copy} 本轮答对 ${score} / ${total} 题，错题已自动加入错题本。</p>
      <div class="result-actions">
        <button class="button button-primary" id="returnToOrigin">${escapeText(quizSession.origin?.label || "返回刚才的位置")}</button>
        ${quizSession.wrongIds.length ? `<button class="button button-ghost" id="retryWrong">只练本轮错题</button>` : ""}
        <button class="button button-ghost" id="newRound">再来一组</button>
        <button class="button button-ghost" id="backToChapters">回章节复习</button>
      </div>
    </div>
  `;

  const wrong = [...new Set(quizSession.wrongIds)];
  const origin = quizSession.origin;
  document.getElementById("returnToOrigin").addEventListener("click", () => {
    returnToQuizOrigin(origin);
  });
  document.getElementById("retryWrong")?.addEventListener("click", () => {
    startQuiz(wrong, null, { origin });
    renderQuizPlayer();
  });
  document.getElementById("newRound").addEventListener("click", () => {
    quizSession = null;
    renderQuiz();
  });
  document.getElementById("backToChapters").addEventListener("click", () => {
    quizSession = null;
    navigate("chapters");
  });
}

function renderQuestionModal(id) {
  const question = questionById[id];
  const options = question.options.map((option, index) => `
    <div class="option-row ${question.accepted.includes(index) ? "is-answer" : ""}">
      <span class="option-letter">${question.type === "judge" ? (index === 0 ? "对" : "错") : LETTERS[index]}</span>
      <span>${option}</span>
    </div>
  `).join("");
  openModal(`
    <span class="section-kicker">第 ${question.id} 题 · ${chapterById[question.chapter].shortName} · ${questionSourceLabel(question)}</span>
    <h2 id="modalTitle">${question.stem}</h2>
    ${question.image ? `<img class="question-image" src="${question.image}" alt="${question.imageAlt}" style="max-width:100%;border-radius:12px">` : ""}
    <div class="option-list">${options}</div>
    <p class="answer-line ${question.warning ? "is-warning" : ""}">答案：${question.answerLabel}</p>
    <p class="explanation">${question.explanation}</p>
  `, isAiQuestion(question) ? "is-ai-generated" : "");
}

function escapeHtml(value) {
  return escapeText(value)
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function padNumber(value) {
  return String(value).padStart(2, "0");
}

function formatExportTimestamp(date) {
  return `${date.getFullYear()}年${padNumber(date.getMonth() + 1)}月${padNumber(date.getDate())}日 ${padNumber(date.getHours())}:${padNumber(date.getMinutes())}`;
}

function formatExportFileStamp(date) {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}_${padNumber(date.getHours())}-${padNumber(date.getMinutes())}`;
}

function buildMistakesExportHtml(questions, generatedAt = new Date()) {
  const items = questions.map(question => {
    const chapter = chapterById[question.chapter];
    const options = question.options.map((option, index) => {
      const isAnswer = question.accepted.includes(index);
      return `
        <li class="option${isAnswer ? " is-answer" : ""}">
          <span class="option-letter">${question.type === "judge" ? (index === 0 ? "对" : "错") : LETTERS[index]}</span>
          <span class="option-text">${escapeHtml(option)}</span>
          ${isAnswer ? '<span class="option-mark">正确答案</span>' : ""}
        </li>
      `;
    }).join("");
    const imageUrl = question.image
      ? new URL(question.image, window.location.href).href
      : "";

    return `
      <article class="question${isAiQuestion(question) ? " is-ai-generated" : ""}">
        <div class="question-meta">
          <span>No.${question.id}</span>
          <span>${escapeHtml(chapter.title)}</span>
          <span>${escapeHtml(question.topic)}</span>
        </div>
        <h2>${escapeHtml(question.stem)}</h2>
        ${imageUrl ? `<img class="question-image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(question.imageAlt || "题目配图")}">` : ""}
        <ol class="options">${options}</ol>
        <div class="answer${question.warning ? " is-warning" : ""}"><strong>参考答案：</strong>${escapeHtml(question.answerLabel)}</div>
        <div class="explanation"><strong>解析：</strong>${escapeHtml(question.explanation)}</div>
        <div class="source">题目来源：${escapeHtml(questionSourceLabel(question))}</div>
      </article>
    `;
  }).join("");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>传感与测控技术 · 错题回顾</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: #1c2b2b;
      background: #f4f1e8;
      font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
      line-height: 1.75;
    }
    main { width: min(920px, calc(100% - 32px)); margin: 32px auto 56px; }
    header {
      margin-bottom: 22px;
      padding: 32px 34px;
      border-radius: 22px;
      color: #fff;
      background: #0f6868;
    }
    header .eyebrow { font-size: 12px; font-weight: 800; letter-spacing: .14em; opacity: .82; }
    h1 { margin: 6px 0 8px; font-family: "Songti SC", SimSun, serif; font-size: 30px; }
    header p { margin: 0; font-size: 13px; color: #d6eeea; }
    .question {
      position: relative;
      overflow: hidden;
      margin-top: 16px;
      padding: 28px 30px;
      border: 1px solid #ddd7c8;
      border-radius: 18px;
      background: #fffdf8;
      break-inside: avoid;
    }
    .question.is-ai-generated::after {
      position: absolute;
      top: 58px;
      right: 18px;
      content: "AI 生成";
      color: rgba(151, 103, 24, 0.1);
      font-size: 44px;
      font-weight: 900;
      letter-spacing: .08em;
      transform: rotate(-12deg);
      pointer-events: none;
    }
    .question-meta { display: flex; flex-wrap: wrap; gap: 7px; }
    .question-meta span {
      padding: 3px 9px;
      border-radius: 999px;
      color: #416361;
      background: #e6f1ef;
      font-size: 11px;
      font-weight: 700;
    }
    .question h2 { margin: 12px 0 16px; font-family: "Songti SC", SimSun, serif; font-size: 19px; line-height: 1.65; }
    .question-image { display: block; max-width: 100%; height: auto; margin: 0 auto 16px; border-radius: 12px; }
    .options { display: grid; gap: 8px; margin: 0 0 17px; padding: 0; list-style: none; }
    .option {
      display: grid;
      grid-template-columns: 28px minmax(0, 1fr) auto;
      align-items: center;
      gap: 8px;
      padding: 9px 12px;
      border: 1px solid #e5e0d5;
      border-radius: 11px;
      background: #faf8f2;
      font-size: 14px;
    }
    .option.is-answer { border-color: #79b9b3; background: #e8f4f2; }
    .option-letter {
      display: grid;
      width: 24px;
      height: 24px;
      place-items: center;
      border-radius: 8px;
      color: #fff;
      background: #758582;
      font-size: 11px;
      font-weight: 800;
    }
    .option.is-answer .option-letter { background: #0f6868; }
    .option-mark { color: #0f6868; font-size: 11px; font-weight: 800; white-space: nowrap; }
    .answer {
      margin-top: 12px;
      padding: 10px 13px;
      border-radius: 11px;
      color: #135d59;
      background: #e3f2ef;
      font-size: 14px;
    }
    .answer.is-warning { color: #765716; background: #f7ecd1; }
    .explanation { margin-top: 10px; color: #536361; font-size: 13px; }
    .source { margin-top: 11px; color: #82908e; font-size: 11px; }
    footer { margin-top: 26px; color: #788684; font-size: 11px; text-align: center; }
    @media print {
      @page { margin: 15mm; }
      body { background: #fff; }
      main { width: 100%; margin: 0; }
      header { padding: 22px 24px; background: #0f6868 !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .question { padding: 20px 22px; break-inside: avoid; }
    }
    @media (max-width: 600px) {
      main { width: min(100% - 20px, 920px); margin-top: 10px; }
      header, .question { padding: 20px 17px; border-radius: 16px; }
      .option { grid-template-columns: 28px minmax(0, 1fr); }
      .option-mark { grid-column: 2; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <div class="eyebrow">传感与测控技术 · 小题冲刺</div>
      <h1>错题回顾</h1>
      <p>共 ${questions.length} 道错题 · 导出时间：${escapeHtml(formatExportTimestamp(generatedAt))}</p>
      <p>答错的题会持续保留，直到在复习网站中手动移出或清空。</p>
    </header>
    ${items}
    <footer>由“小题冲刺复习网站”导出，可直接用浏览器打开或打印 / 保存为 PDF。</footer>
  </main>
</body>
</html>`;
}

function exportMistakes() {
  const ids = [...state.mistakes].sort((a, b) => a - b);
  const wrongQuestions = ids.map(id => questionById[id]).filter(Boolean);
  if (!wrongQuestions.length) {
    showToast("错题本为空，暂时没有可导出的题目");
    return;
  }

  const now = new Date();
  const html = buildMistakesExportHtml(wrongQuestions, now);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `传感与测控技术_错题回顾_${formatExportFileStamp(now)}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  showToast(`已导出 ${wrongQuestions.length} 道错题`);
}

function renderMistakes() {
  renderSidebar();
  const view = document.getElementById("mistakesView");
  const ids = [...state.mistakes].sort((a, b) => a - b);
  const wrongQuestions = ids.map(id => questionById[id]).filter(Boolean);

  view.innerHTML = `
    <header class="page-heading">
      <div>
        <span class="section-kicker">针对薄弱点</span>
        <h1 id="mistakesViewTitle">错题回顾</h1>
        <p>答错的题会持续收在这里，之后答对也不会自动移出；只有手动移出或清空时才会删除。</p>
      </div>
    </header>
    ${wrongQuestions.length ? `
      <div class="mistake-toolbar">
        <p>当前共 ${wrongQuestions.length} 道错题</p>
        <div class="practice-actions">
          <button class="button button-primary" id="practiceMistakes">错题重练</button>
          <button class="small-button" id="exportMistakes" title="导出为 HTML，可用浏览器打开或打印为 PDF">导出错题</button>
          <button class="small-button" id="clearMistakes">清空错题本</button>
        </div>
      </div>
      <div class="mistake-list">
        ${wrongQuestions.map(question => `
          <article class="mistake-item${isAiQuestion(question) ? " is-ai-generated" : ""}">
            <span class="example-id">No.${question.id}</span>
            <div>
              <h3>${question.stem}</h3>
              <p>${chapterById[question.chapter].title} · ${question.topic} · 题目来源：${questionSourceLabel(question)}</p>
            </div>
            <div>
              <button class="remove-mistake" data-view-mistake="${question.id}">看解析</button>
              <button class="remove-mistake" data-remove-mistake="${question.id}">移出</button>
            </div>
          </article>
        `).join("")}
      </div>
    ` : `
      <div class="mistake-empty">
        <span class="empty-mark">净</span>
        <h2>错题本是空的</h2>
        <p>去随机自测做一组题，答错的题会自动出现在这里。</p>
        <button class="button button-primary" data-route="quiz" style="margin-top:14px">开始随机自测</button>
      </div>
    `}
  `;

  view.querySelectorAll("[data-view-mistake]").forEach(button => {
    button.addEventListener("click", () => renderQuestionModal(Number(button.dataset.viewMistake)));
  });
  view.querySelectorAll("[data-remove-mistake]").forEach(button => {
    button.addEventListener("click", () => {
      const id = Number(button.dataset.removeMistake);
      state.mistakes = state.mistakes.filter(item => item !== id);
      saveState();
      renderMistakes();
      showToast("已移出错题本");
    });
  });
  document.getElementById("practiceMistakes")?.addEventListener("click", () => {
    startQuiz(ids);
    navigate("quiz");
    renderQuiz();
  });
  document.getElementById("exportMistakes")?.addEventListener("click", exportMistakes);
  document.getElementById("clearMistakes")?.addEventListener("click", () => {
    if (window.confirm("确定清空错题本吗？学习记录中的“已掌握”不会改变。")) {
      state.mistakes = [];
      saveState();
      renderMistakes();
    }
  });
  view.querySelectorAll("[data-route]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.route));
  });
}

function renderCram() {
  renderSidebar();
  const view = document.getElementById("cramView");
  const topics = ["全部", ...new Set(CRAM_CARDS.map(card => card.topic))];
  const filtered = cramFilter === "all"
    ? CRAM_CARDS
    : CRAM_CARDS.filter(card => card.topic === cramFilter);

  view.innerHTML = `
    <header class="page-heading">
      <div>
        <span class="section-kicker">进考场前最后十分钟</span>
        <h1 id="cramViewTitle">考前速记</h1>
        <p>20 条结论覆盖全部高频小题。先尝试口头回答，再点击卡片核对，不要只做被动阅读。</p>
      </div>
    </header>
    <div class="cram-controls">
      <div class="cram-tabs">
        ${topics.map(topic => `<button class="cram-tab ${cramFilter === topic || (topic === "全部" && cramFilter === "all") ? "is-active" : ""}" data-cram-topic="${topic === "全部" ? "all" : topic}">${topic}</button>`).join("")}
      </div>
      <button class="small-button" id="toggleCramMask">${revealedCram.size ? "统一遮住" : "全部显示"}</button>
    </div>
    <div class="cram-grid">
      ${filtered.map((card, index) => {
        const originalIndex = CRAM_CARDS.indexOf(card);
        const revealed = revealedCram.has(originalIndex);
        return `
          <article class="cram-card ${revealed ? "" : "is-blurred"}" data-cram-index="${originalIndex}" data-number="${String(originalIndex + 1).padStart(2, "0")}">
            <p>${card.text}</p>
          </article>
        `;
      }).join("")}
    </div>
  `;

  view.querySelectorAll("[data-cram-topic]").forEach(button => {
    button.addEventListener("click", () => {
      cramFilter = button.dataset.cramTopic;
      renderCram();
    });
  });
  view.querySelectorAll(".cram-card").forEach(card => {
    card.addEventListener("click", () => {
      const index = Number(card.dataset.cramIndex);
      if (revealedCram.has(index)) revealedCram.delete(index);
      else revealedCram.add(index);
      card.classList.toggle("is-blurred");
    });
  });
  document.getElementById("toggleCramMask").addEventListener("click", () => {
    if (revealedCram.size) {
      revealedCram.clear();
      renderCram();
    } else {
      CRAM_CARDS.forEach((_, index) => revealedCram.add(index));
      renderCram();
    }
  });
}

function openModal(html, className = "") {
  const backdrop = document.getElementById("modalBackdrop");
  document.querySelector(".modal").className = `modal ${className}`.trim();
  document.getElementById("modalBody").innerHTML = html;
  backdrop.hidden = false;
  document.body.style.overflow = "hidden";
  document.getElementById("modalClose").focus();
}

function closeModal() {
  document.getElementById("modalBackdrop").hidden = true;
  document.body.style.overflow = "";
}

function openSourcesModal() {
  const canOpenLocalSources = window.location.protocol === "file:";
  openModal(`
    <span class="section-kicker">可追溯</span>
    <h2 id="modalTitle">资料依据</h2>
    <p>知识点按六章课件重排；题目、选项、解析与原图来自工作区已有资料。${canOpenLocalSources
      ? "点击可在浏览器中打开对应文件。"
      : "线上版本仅公开复习网站，原始课件与文档保存在本地工作区，不随网站发布。"}</p>
    <div class="source-list">
      ${SOURCE_DOCS.map(source => canOpenLocalSources ? `
        <a class="source-link" href="${source.href}" target="_blank" rel="noreferrer">
          <span class="source-type">${source.type}</span>
          <span><strong>${source.title}</strong><small>${source.note}</small></span>
          <span>↗</span>
        </a>
      ` : `
        <div class="source-link">
          <span class="source-type">${source.type}</span>
          <span><strong>${source.title}</strong><small>${source.note}</small></span>
          <span>本地</span>
        </div>
      `).join("")}
    </div>
  `);
}

function resetProgress() {
  if (!window.confirm("确定重置所有阅读、掌握和错题记录吗？")) return;
  state = { ...defaultState };
  quizSession = null;
  revealedCram = new Set();
  saveState();
  navigate("chapters");
  showToast("学习记录已重置");
}

function parseHash() {
  const hash = location.hash.replace(/^#/, "");
  if (hash.startsWith("chapter/")) {
    const id = hash.split("/")[1];
    if (chapterById[id]) return { route: "chapter", chapterId: id };
  }
  if (["chapters", "quiz", "mistakes", "cram"].includes(hash)) return { route: hash };
  return { route: "chapters" };
}

function bindGlobalEvents() {
  document.querySelectorAll("[data-route]").forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();
      if (button.dataset.route === "quiz" && quizSession) quizSession = null;
      navigate(button.dataset.route);
    });
  });

  document.getElementById("startReview").addEventListener("click", () => {
    navigate("chapter", { chapterId: "ch1" });
  });
  document.getElementById("quickQuiz").addEventListener("click", () => {
    startQuiz(null, 10, { origin: createQuizOrigin(document.getElementById("quickQuiz")) });
    navigate("quiz");
    renderQuiz();
  });
  document.getElementById("openSources").addEventListener("click", openSourcesModal);
  document.getElementById("resetProgress").addEventListener("click", resetProgress);
  document.getElementById("themeToggle").addEventListener("click", toggleTheme);
  document.getElementById("mobileThemeToggle").addEventListener("click", toggleTheme);

  document.getElementById("mobileMenuButton").addEventListener("click", event => {
    const sidebar = document.querySelector(".sidebar");
    const open = sidebar.classList.toggle("is-open");
    event.currentTarget.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("click", event => {
    const sidebar = document.querySelector(".sidebar");
    const menuButton = document.getElementById("mobileMenuButton");
    if (sidebar.classList.contains("is-open") && !sidebar.contains(event.target) && !menuButton.contains(event.target)) {
      closeMobileMenu();
    }
  });

  document.getElementById("modalClose").addEventListener("click", closeModal);
  document.getElementById("modalBackdrop").addEventListener("click", event => {
    if (event.target.id === "modalBackdrop") closeModal();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeModal();
      closeMobileMenu();
      hideSelectionAsk();
      if (document.body.classList.contains("chat-is-open")) closeAiPanel();
    }
  });
  window.addEventListener("hashchange", () => {
    const parsed = parseHash();
    navigate(parsed.route, parsed.chapterId ? { chapterId: parsed.chapterId } : {});
  });
}

function init() {
  applyTheme(getTheme());
  bindGlobalEvents();
  initAiChat();
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  systemTheme.addEventListener?.("change", event => {
    let hasSavedTheme = false;
    try {
      hasSavedTheme = Boolean(localStorage.getItem(THEME_KEY));
    } catch (error) {
      hasSavedTheme = false;
    }
    if (!hasSavedTheme) {
      applyTheme(event.matches ? "dark" : "light", { animate: true });
    }
  });
  const parsed = parseHash();
  navigate(parsed.route, parsed.chapterId ? { chapterId: parsed.chapterId } : {});
}

document.addEventListener("DOMContentLoaded", init);
