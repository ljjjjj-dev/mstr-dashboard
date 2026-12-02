// MSTR 看盘 · 内置 TradingAgents AI 投研模块

const PROVIDER_MODELS = {
  openai: [
    { value: 'openai/gpt-4.1-mini', label: 'OpenAI GPT-4.1 mini（省额度 · 稳）' },
    { value: 'openai/gpt-4.1', label: 'OpenAI GPT-4.1（深度）' },
  ],
  google: [
    { value: 'google/gemini-3-flash-preview', label: 'Gemini 3 Flash（免费）' },
  ],
  tauric: [
    { value: 'tauric', label: 'Tauric（每日免费 1 次）' },
  ],
  deepseek: [
    { value: 'deepseek/deepseek-reasoner', label: 'DeepSeek Reasoner' },
    { value: 'deepseek/deepseek-chat', label: 'DeepSeek Chat' },
  ],
  openrouter: [
    { value: '__custom__', label: 'OpenRouter（自定义）' },
  ],
};

const AI_TEMPLATES = [
  {
    tag: '总览',
    title: '解读今日看盘总览',
    desc: '基于此刻 MSTR/BTC/mNAV/VIX 精准快照，结合最新新闻做白话四答',
    includePlan: false,
    prompt: '请基于上方同步的实时看盘快照，结合今日最新英文新闻与 SEC 公告，用中文白话回答：1) 当前 mNAV 估值处于什么位置、贵不贵；2) MSTR 与 BTC 的趋势配合如何；3) 近期最重要的 2 条市场催化或利空；4) 今天最需要盯紧的 1 个风险点。',
  },
  {
    tag: '持币',
    title: 'mNAV 与每股含币量拆解',
    desc: '最新 8-K 买币公告、优先股/增发稀释与下季财报前瞻',
    includePlan: false,
    prompt: '请基于当前看盘中的持币与 mNAV 口径，联网检索 Strategy Inc 最新 SEC 8-K 公告与新闻，用中文拆解：1) 近期买币与融资（增发/可转债/优先股）对「每股含币量（BPS）」是增厚还是稀释；2) 现行官网 mNAV 与纯市值/BTC 价值的差异逻辑；3) 下一次财报市场最关注的分歧点。',
  },
  {
    tag: '风控',
    title: '资本结构与空头挑刺',
    desc: '专门找亏钱点：BTC 暴跌 20%/40% 压力、债务与指数变动风险',
    includePlan: false,
    prompt: '请站在谨慎风控和空头研究员视角，结合当前看盘快照，用中文拆解 MSTR 最容易导致大跌的 4 个风险：1) 若 BTC 回调 20% 和 40%，MSTR 的杠杆回撤压力；2) 债务到期、优先股股息与持续增发风险；3) 指数剔除或机构资金流出隐患；4) 最值得提前盯防的早期预警信号。',
  },
  {
    tag: 'BTC',
    title: 'BTC 盘面与 ETF 资金流',
    desc: '现货 ETF 净流入/流出、宏观流动性与对 MSTR 的短期传导',
    includePlan: false,
    prompt: '请结合当前 BTC 现价与看盘结构，联网检索近期现货 BTC ETF 资金流向、宏观利率预期与加密市场情绪，用中文分析比特币短期关键支撑/阻力逻辑，以及对 MSTR 的弹性传导。',
  },
  {
    tag: '计划',
    title: '体检我的持仓与交易计划',
    desc: '自动带入你的脱敏成本线与触发规则，做极端回撤与纪律体检',
    includePlan: true,
    prompt: '请结合上方同步的当前看盘数据以及我勾选附带的脱敏持仓成本与交易规则，用中文做一份冷静客观的「交易计划体检」：1) 对比现价与成本线的安全垫及极端熊市回撤压力；2) 检查我设定的价格/回撤/200日线/mNAV 规则是否存在盲区或互相矛盾；3) 给出 3 条可落地的纪律优化建议（不构成投资建议）。',
  },
  {
    tag: 'QDII',
    title: '美股大盘与 QDII 定投节奏',
    desc: '纳指 100 / 标普 500 估值、VIX、美联储利率与定投建议',
    includePlan: false,
    prompt: '请结合当前 VIX 恐慌指数，联网检索纳指 100 (QQQ) 与标普 500 (SPY) 最新走势、估值分位、美联储利率预期与领涨领跌板块，用中文分析当前更适合匀速定投场外 QDII、逢跌加码还是控制仓位节奏。',
  },
];

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inlineMd(text) {
  let s = esc(text);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/\[(e?\d+)\]/g, '<span class="ai-cite">[$1]</span>');
  return s;
}

function renderMd(md) {
  if (!md) return '';
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let inList = false, listTag = 'ul', inCode = false, inTable = false;
  const closeList = () => { if (inList) { html += `</${listTag}>`; inList = false; } };
  const closeTable = () => { if (inTable) { html += '</tbody></table>'; inTable = false; } };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      closeList(); closeTable();
      html += inCode ? '</code></pre>' : '<pre><code>';
      inCode = !inCode;
      continue;
    }
    if (inCode) { html += esc(line) + '\n'; continue; }
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      closeList();
      const cells = line.trim().slice(1, -1).split('|').map((c) => c.trim());
      const next = (lines[i + 1] || '').trim();
      if (!inTable && next.startsWith('|') && /^[\|\s:\-]+$/.test(next)) {
        html += '<div class="table-wrap"><table><thead><tr>' + cells.map((c) => `<th>${inlineMd(c)}</th>`).join('') + '</tr></thead><tbody>';
        inTable = true; i++; continue;
      }
      if (inTable) {
        html += '<tr>' + cells.map((c) => `<td>${inlineMd(c)}</td>`).join('') + '</tr>';
        continue;
      }
    } else if (inTable) {
      html += '</tbody></table></div>';
      inTable = false;
    }
    if (!line.trim()) { closeList(); continue; }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { closeList(); html += '<hr>'; continue; }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) { closeList(); html += `<h${h[1].length}>${inlineMd(h[2])}</h${h[1].length}>`; continue; }
    if (line.trim().startsWith('> ')) { closeList(); html += `<blockquote>${inlineMd(line.trim().slice(2))}</blockquote>`; continue; }
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    if (ul) {
      if (!inList || listTag !== 'ul') { closeList(); html += '<ul>'; inList = true; listTag = 'ul'; }
      html += `<li>${inlineMd(ul[1])}</li>`; continue;
    }
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ol) {
      if (!inList || listTag !== 'ol') { closeList(); html += '<ol>'; inList = true; listTag = 'ol'; }
      html += `<li>${inlineMd(ol[1])}</li>`; continue;
    }
    closeList();
    html += `<p>${inlineMd(line)}</p>`;
  }
  closeList();
  if (inTable) html += '</tbody></table></div>';
  if (inCode) html += '</code></pre>';
  return html;
}

function fmtTime(iso) {
  try {
    return new Date(iso).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

export function initAiTab({ getSnapshot, getPlanSummary }) {
  const $ = (id) => document.getElementById(id);
  let initialized = false;
  let reports = [];
  let currentReport = null;
  let activeSessionId = '';
  let abortCtrl = null;
  let timerId = null;

  function refreshContextPreview() {
    const el = $('aiCtxPreview');
    if (!el) return;
    const snap = getSnapshot();
    el.textContent = snap.brief || '行情加载中，稍后自动同步实时快照…';
  }

  function renderModelSelect(connected) {
    const sel = $('aiModelSelect');
    const prev = localStorage.getItem('mstr_ai_model') || '';
    const opts = [];
    for (const [prov, list] of Object.entries(PROVIDER_MODELS)) {
      if (connected && connected[prov]) {
        for (const m of list) opts.push(m);
      }
    }
    if (!opts.length) opts.push({ value: '', label: '默认模型' });
    else opts.unshift({ value: '', label: '模型：默认自动' });
    sel.innerHTML = opts.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
    if (prev && opts.some((o) => o.value === prev)) {
      sel.value = prev;
    } else if (opts.some((o) => o.value === 'openai/gpt-4.1-mini')) {
      sel.value = 'openai/gpt-4.1-mini';
    }
  }

  function renderTools(tools) {
    $('aiToolPills').innerHTML = (tools || []).map((t) => `
      <span class="ai-tool-pill ${t.status === 'done' ? 'done' : ''}">
        <b>${esc(t.name || 'tool')}</b>
        ${t.label ? `<span>${esc(t.label)}</span>` : ''}
        ${t.summary ? `<span class="ai-tool-sum">· ${esc(t.summary)}</span>` : (t.status === 'running' ? '<span>查询中…</span>' : '')}
      </span>
    `).join('');
  }

  function renderSources(sources) {
    const box = $('aiSourcesBox');
    if (!sources || !sources.length) { box.hidden = true; return; }
    box.hidden = false;
    $('aiSourcesGrid').innerHTML = sources.map((s, idx) => `
      <span class="ai-source-chip">
        <b>[${idx + 1}]</b> ${esc(s.name || '')} ${esc(s.label || '')} ${s.source ? `· ${esc(s.source)}` : ''} ${s.asOf ? `(${esc(s.asOf)})` : ''}
      </span>
    `).join('');
  }

  function showErr(msg) {
    const box = $('aiErrorBox');
    if (!msg) { box.hidden = true; box.textContent = ''; return; }
    box.textContent = msg;
    box.hidden = false;
  }

  function displayReport(rep) {
    currentReport = rep;
    $('aiReportCard').hidden = false;
    $('aiReportTitle').textContent = rep.question;
    const meta = [];
    if (rep.createdAt) meta.push(fmtTime(rep.createdAt));
    if (rep.durationMs) meta.push(`${(rep.durationMs / 1000).toFixed(1)}s`);
    if (rep.model && rep.model !== 'default') meta.push(rep.model);
    if (rep.hasContext) meta.push('已带入看盘快照');
    $('aiReportMeta').textContent = meta.join(' · ');

    const strip = $('aiToolsStrip');
    if (rep.tools && rep.tools.length) {
      strip.hidden = false;
      strip.classList.add('collapsed');
      $('aiToolsStatus').textContent = `▸ 查看 ${rep.tools.length} 项数据工具调用`;
      $('aiElapsed').textContent = rep.durationMs ? `${(rep.durationMs / 1000).toFixed(1)}s` : '';
      renderTools(rep.tools);
    } else {
      strip.hidden = true;
    }

    $('aiReportBody').innerHTML = renderMd(rep.answer);
    renderSources(rep.sources);
    renderHistory();
  }

  function renderHistory() {
    $('aiHistoryCount').textContent = `${reports.length} 份`;
    if (!reports.length) {
      $('aiHistoryList').innerHTML = '<div class="card-sub" style="padding:8px 0">还没有保存过 AI 投研报告，点击上方模板即可开始。</div>';
      return;
    }
    $('aiHistoryList').innerHTML = reports.map((r) => `
      <div class="ai-hist-item ${currentReport && currentReport.id === r.id ? 'active' : ''}" data-id="${esc(r.id)}">
        <div style="min-width:0;flex:1">
          <div class="ai-hist-q">${esc(r.question)}</div>
          <div class="ai-hist-meta">${fmtTime(r.createdAt)} · ${r.durationMs ? (r.durationMs / 1000).toFixed(1) + 's' : ''} ${r.hasContext ? '· 含看盘快照' : ''}</div>
        </div>
        <button class="pill-btn sm" data-del="${esc(r.id)}" type="button">删除</button>
      </div>
    `).join('');
  }

  function clearFollowup() {
    activeSessionId = '';
    $('aiFollowupBadge').hidden = true;
  }

  async function runResearch() {
    const question = $('aiQuestion').value.trim();
    if (!question || abortCtrl) return;

    showErr('');
    abortCtrl = new AbortController();
    $('aiRunBtn').disabled = true;
    $('aiStopBtn').hidden = false;
    $('aiReportCard').hidden = false;
    $('aiReportTitle').textContent = question;
    $('aiReportMeta').textContent = 'TradingAgents 多代理引擎运行中…';
    $('aiReportBody').innerHTML = '';
    $('aiSourcesBox').hidden = true;

    const strip = $('aiToolsStrip');
    strip.hidden = false;
    strip.classList.remove('collapsed');
    $('aiToolsStatus').innerHTML = '<span class="ai-spin"></span>正在规划研究步骤并拉取实时行情/公告…';
    $('aiToolPills').innerHTML = '';

    const parts = [];
    if ($('aiAttachSnap').checked) {
      const snap = getSnapshot();
      if (snap.text) parts.push(snap.text);
    }
    if ($('aiAttachPlan').checked) {
      const plan = getPlanSummary();
      if (plan) parts.push(plan);
    }

    const started = Date.now();
    timerId = setInterval(() => {
      $('aiElapsed').textContent = `${((Date.now() - started) / 1000).toFixed(1)}s`;
    }, 200);

    let liveText = '';
    const liveTools = [];
    const toolIdx = new Map();

    try {
      const res = await fetch('/api/ai/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          contextSummary: parts.join('\n\n'),
          model: $('aiModelSelect').value,
          reasoning: $('aiReasoningSelect').value,
          sessionId: activeSessionId,
        }),
        signal: abortCtrl.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let streamDone = false;
      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const chunks = buf.split('\n\n');
        buf = chunks.pop() || '';
        for (const chunk of chunks) {
          let evName = 'message', dataStr = '';
          for (const l of chunk.split('\n')) {
            if (l.startsWith('event:')) evName = l.slice(6).trim();
            else if (l.startsWith('data:')) dataStr += l.slice(5).trim();
          }
          if (!dataStr) continue;
          let payload;
          try { payload = JSON.parse(dataStr); } catch { continue; }

          if (evName === 'tool_start') {
            toolIdx.set(payload.call, liveTools.length);
            liveTools.push(payload);
            renderTools(liveTools);
          } else if (evName === 'tool_done') {
            const idx = toolIdx.get(payload.call);
            if (idx !== undefined) liveTools[idx] = payload;
            else liveTools.push(payload);
            renderTools(liveTools);
          } else if (evName === 'delta') {
            liveText += payload.text || '';
            $('aiReportBody').innerHTML = renderMd(liveText);
          } else if (evName === 'error') {
            clearInterval(timerId);
            timerId = null;
            const msg = payload.kind === 'rate_limited'
              ? `当前模型额度/频率受限，建议在下方切换为 OpenAI GPT-4.1 mini 或其他模型。\n详情：${payload.message}`
              : (payload.message || '执行出错');
            showErr(msg);
            $('aiToolsStatus').textContent = '执行中止';
            $('aiReportMeta').textContent = '请求未完成';
            streamDone = true;
            break;
          } else if (evName === 'done' && payload.report) {
            clearInterval(timerId);
            timerId = null;
            reports.unshift(payload.report);
            displayReport(payload.report);
            clearFollowup();
            streamDone = true;
            break;
          }
        }
      }
      if (streamDone) reader.cancel().catch(() => {});
    } catch (err) {
      if (err.name === 'AbortError') $('aiToolsStatus').textContent = '已手动停止';
      else showErr(err.message || '请求失败');
    } finally {
      clearInterval(timerId);
      abortCtrl = null;
      $('aiRunBtn').disabled = false;
      $('aiStopBtn').hidden = true;
    }
  }

  async function onEnterTab() {
    refreshContextPreview();
    if (initialized) return;
    initialized = true;

    // Render 6 MSTR-aligned templates
    $('aiTplGrid').innerHTML = AI_TEMPLATES.map((t, i) => `
      <button class="ai-tpl-btn" data-idx="${i}" type="button">
        <div class="ai-tpl-top"><span>${esc(t.title)}</span><span class="ai-tpl-tag">${esc(t.tag)}</span></div>
        <div class="ai-tpl-desc">${esc(t.desc)}</div>
      </button>
    `).join('');

    $('aiTplGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('.ai-tpl-btn');
      if (!btn) return;
      $('aiTplGrid').querySelectorAll('.ai-tpl-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tpl = AI_TEMPLATES[Number(btn.dataset.idx)];
      clearFollowup();
      $('aiQuestion').value = tpl.prompt;
      if (tpl.includePlan) $('aiAttachPlan').checked = true;
      $('aiQuestion').focus();
    });

    $('aiModelSelect').onchange = () => localStorage.setItem('mstr_ai_model', $('aiModelSelect').value);
    $('aiRunBtn').onclick = runResearch;
    $('aiStopBtn').onclick = () => { if (abortCtrl) abortCtrl.abort(); };
    $('aiClearBtn').onclick = () => {
      $('aiQuestion').value = '';
      $('aiTplGrid').querySelectorAll('.ai-tpl-btn').forEach((b) => b.classList.remove('active'));
      clearFollowup();
      $('aiQuestion').focus();
    };
    $('aiClearFollowup').onclick = clearFollowup;
    $('aiQuestion').addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); runResearch(); }
    });

    $('aiToolsToggle').onclick = () => {
      if (!currentReport || !currentReport.tools || !currentReport.tools.length) return;
      const collapsed = $('aiToolsStrip').classList.toggle('collapsed');
      $('aiToolsStatus').textContent = `${collapsed ? '▸ 查看' : '▾ 收起'} ${currentReport.tools.length} 项数据工具调用`;
    };

    $('aiFollowupBtn').onclick = () => {
      if (!currentReport || !currentReport.sessionId) return;
      activeSessionId = currentReport.sessionId;
      $('aiFollowupBadge').hidden = false;
      $('aiQuestion').value = '';
      $('aiQuestion').placeholder = '基于当前研报继续追问…';
      $('aiQuestion').focus();
    };
    $('aiCopyBtn').onclick = async () => {
      if (!currentReport) return;
      await navigator.clipboard.writeText(currentReport.answer || '');
      const old = $('aiCopyBtn').textContent;
      $('aiCopyBtn').textContent = '已复制 ✓';
      setTimeout(() => ($('aiCopyBtn').textContent = old), 1500);
    };
    $('aiExportBtn').onclick = () => {
      if (!currentReport) return;
      const md = `# ${currentReport.question}\n\n> 生成时间：${fmtTime(currentReport.createdAt)}\n\n${currentReport.answer}\n`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
      a.download = `MSTR-AI投研-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
    };

    $('aiHistoryList').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        const id = del.dataset.del;
        await fetch('/api/ai/delete-report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        reports = reports.filter((r) => r.id !== id);
        if (currentReport && currentReport.id === id) {
          currentReport = null;
          $('aiReportCard').hidden = true;
        }
        renderHistory();
        return;
      }
      const item = e.target.closest('.ai-hist-item');
      if (!item) return;
      const found = reports.find((r) => r.id === item.dataset.id);
      if (found) displayReport(found);
    });

    try {
      const [stRes, repRes] = await Promise.all([fetch('/api/ai/status'), fetch('/api/ai/reports')]);
      const st = await stRes.json();
      if (st.available) {
        $('aiEngineStatus').textContent = `TradingAgents v${st.version} · 已就绪`;
        $('aiEngineDot').style.background = 'var(--state-ok)';
        $('aiInstallHint').hidden = true;
        renderModelSelect(st.connected || {});
      } else {
        $('aiEngineStatus').textContent = '未检测到 tradingagents CLI';
        $('aiEngineDot').style.background = 'var(--state-warn)';
        $('aiInstallHint').hidden = false;
      }
      const rData = await repRes.json();
      reports = rData.reports || [];
      renderHistory();
      if (reports.length) displayReport(reports[0]);
    } catch {
      $('aiEngineStatus').textContent = 'AI 接口连接失败';
    }
  }

  return { onEnterTab, refreshContextPreview };
}
