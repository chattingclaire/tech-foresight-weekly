(() => {
  "use strict";

  const content = document.getElementById("report-content");
  const period = document.getElementById("report-period");
  const nav = document.getElementById("week-nav");
  const select = document.getElementById("week-select");
  const print = document.getElementById("print-week");
  const jumpToTalk = document.getElementById("jump-to-talk");
  const status = document.getElementById("navigation-status");
  const main = document.getElementById("weekly-content");
  const list = Array.isArray(window.WEEKLY_REPORTS) ? window.WEEKLY_REPORTS : [];
  const byId = new Map();
  const links = new Map();
  let current = "";

  function text(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  function asList(value) {
    return Array.isArray(value) ? value : [];
  }

  function paragraphs(container, value) {
    const blocks = Array.isArray(value) ? value : text(value).split(/\n+/);
    for (const block of blocks.map(text).filter(Boolean)) container.append(el("p", "", block));
  }

  function dateKey(report) {
    for (const value of [report.asOf, report.period, report.id]) {
      const match = text(value).match(/(20\d{2})[-年./](\d{1,2})[-月./](\d{1,2})/);
      if (match) return Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3]);
    }
    return 0;
  }

  for (const item of list) {
    const id = text(item?.id);
    if (id && !byId.has(id)) byId.set(id, item);
  }
  const ordered = [...byId.entries()].sort((a, b) => dateKey(b[1]) - dateKey(a[1]));

  function navigation() {
    const groups = new Map();
    for (const [id, week] of ordered) {
      const year = String(dateKey(week)).slice(0, 4);
      if (!groups.has(year)) {
        const section = el("div");
        if (year !== "0") section.append(el("h3", "archive-year", year + " 年"));
        const ul = el("ul", "archive-list");
        section.append(ul);
        nav.append(section);
        groups.set(year, ul);
      }
      const date = text(week.navDate) || text(week.period) || id;
      const label = text(week.navLabel) || text(week.title);
      const link = el("a", "week-link");
      link.href = "#" + encodeURIComponent(id);
      link.append(el("span", "nav-date", date));
      if (label && label !== date) link.append(el("span", "nav-label", label));
      const li = el("li");
      li.append(link);
      groups.get(year).append(li);
      links.set(id, link);
      const option = el("option", "", [date, label].filter(Boolean).join("　"));
      option.value = id;
      select.append(option);
    }
  }

  function section(title) {
    const node = el("section", "section");
    node.append(el("h2", "", title));
    return node;
  }

  function createChart(chart) {
    if (!chart) return null;
    const max = Number.isFinite(chart.max) && chart.max > 0 ? chart.max : 20;
    const rows = asList(chart.rows).filter(row =>
      row && text(row.label) && [row.before, row.after].every(v =>
        typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max));
    if (!rows.length) return null;
    const figure = el("figure", "chart");
    figure.append(el("figcaption", "", text(chart.title) || "平均命中数"));
    const legend = el("div", "legend");
    const series = [
      ["before", text(chart.beforeLabel) || "原方案"],
      ["after", text(chart.afterLabel) || "调整后"]
    ];
    for (const [key, label] of series) {
      const item = el("span", "", label);
      const swatch = el("i", "key " + key);
      swatch.setAttribute("aria-hidden", "true");
      item.prepend(swatch);
      legend.append(item);
    }
    figure.append(legend);
    for (const row of rows) {
      const group = el("div", "comparison");
      group.append(el("p", "chart-label", text(row.label)));
      for (const [key, label] of series) {
        const line = el("div", "bar-line");
        const track = el("div", "track");
        track.setAttribute("aria-hidden", "true");
        const bar = el("span", "bar " + key);
        bar.style.width = (row[key] / max * 100) + "%";
        track.append(bar);
        const number = el("span", "value");
        number.append(el("span", "visually-hidden", label + " "), document.createTextNode(row[key].toFixed(1)));
        line.append(track, number);
        group.append(line);
      }
      if (text(row.context)) group.append(el("p", "chart-context", text(row.context)));
      figure.append(group);
    }
    if (text(chart.note)) figure.append(el("p", "chart-note", text(chart.note)));
    return figure;
  }

  async function copyTalk(value, button, feedback, body) {
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        success = true;
      }
    } catch { /* Local-file or restricted contexts can still support native copying. */ }
    if (!success) {
      const input = el("textarea", "visually-hidden");
      input.value = value;
      input.setAttribute("readonly", "");
      document.body.append(input);
      input.focus();
      input.select();
      try { success = document.execCommand("copy"); } catch { /* Offer manual selection below. */ }
      input.remove();
      button.focus({ preventScroll: true });
    }
    if (success) {
      feedback.textContent = "讲稿已复制。";
    } else {
      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(body);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      feedback.textContent = "请使用系统复制命令复制已选中的讲稿。";
    }
  }

  function show(id) {
    const week = byId.get(id);
    if (!week || id === current) return;
    const changing = Boolean(current);
    current = id;
    for (const [linkId, link] of links) {
      if (linkId === id) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    select.value = id;
    const heading = text(week.title) || text(week.navLabel) || "研究周报";
    document.title = heading + " · 技术预见研究周报";
    period.textContent = text(week.period) || text(week.navDate);
    const fragment = document.createDocumentFragment();
    const header = el("header", "overview");
    header.append(el("h1", "", heading));
    if (text(week.asOf)) header.append(el("span", "as-of", "资料截至 " + text(week.asOf)));
    const summary = el("div", "summary");
    paragraphs(summary, week.summary);
    if (summary.childElementCount) header.append(summary);
    fragment.append(header);

    const findings = asList(week.findings).filter(f => f && (text(f.heading) || text(f.text)));
    const chart = createChart(week.chart);
    if (chart) fragment.append(chart);
    if (findings.length) {
      const progress = section(text(week.findingsTitle) || "本周进展");
      const group = el("div", "findings");
      for (const finding of findings) {
        const row = el("div", "finding");
        if (text(finding.heading)) row.append(el("h3", "", text(finding.heading)));
        if (text(finding.text)) row.append(el("p", "", text(finding.text)));
        group.append(row);
      }
      progress.append(group);
      fragment.append(progress);
    }
    function tableNode(tbl) {
      const head = asList(tbl?.head).map(text);
      const rows = asList(tbl?.rows).filter(Array.isArray);
      if (!head.length || !rows.length) return null;
      const wrap = el("div", "table-wrap");
      if (text(tbl.caption)) wrap.append(el("p", "table-caption", text(tbl.caption)));
      const table = el("table", "data-table");
      const thead = el("thead"); const tr = el("tr");
      for (const h of head) tr.append(el("th", "", h));
      thead.append(tr); table.append(thead);
      const tbody = el("tbody");
      for (const row of rows) {
        const r = el("tr");
        for (const cell of row) r.append(el("td", "", String(cell ?? "")));
        tbody.append(r);
      }
      table.append(tbody); wrap.append(table);
      return wrap;
    }
    function listNode(items, ordered) {
      const vals = asList(items).map(text).filter(Boolean);
      if (!vals.length) return null;
      const ul = el(ordered ? "ol" : "ul", "next-list");
      for (const v of vals) ul.append(el("li", "", v));
      return ul;
    }
    function figureNode(f) {
      if (!text(f?.src)) return null;
      const fig = el("figure", "photo");
      const img = el("img");
      img.src = text(f.src); img.alt = text(f.alt) || text(f.caption) || ""; img.loading = "lazy";
      fig.append(img);
      if (text(f.caption)) fig.append(el("figcaption", "", text(f.caption)));
      return fig;
    }
    function demoNode(d) {
      if (!text(d?.href)) return null;
      const box = el("div", "demo-card");
      const head = el("div", "demo-head");
      const info = el("div", "demo-info");
      if (text(d.title)) info.append(el("h3", "demo-title", text(d.title)));
      if (text(d.desc)) info.append(el("p", "demo-desc", text(d.desc)));
      const btn = el("a", "demo-link", text(d.linkText) || "打开全屏交互演示 ↗");
      btn.href = text(d.href);
      btn.target = "_blank";
      btn.rel = "noopener noreferrer";
      head.append(info, btn);
      box.append(head);
      if (d.embed) {
        const frameWrap = el("div", "demo-frame-wrap");
        const iframe = document.createElement("iframe");
        iframe.src = text(d.href);
        iframe.title = text(d.title) || "动态流程仿真演示";
        iframe.loading = "lazy";
        iframe.className = "demo-frame";
        if (Number.isFinite(d.height)) iframe.style.height = d.height + "px";
        frameWrap.append(iframe);
        box.append(frameWrap);
      }
      if (text(d.caption)) box.append(el("p", "demo-caption", text(d.caption)));
      return box;
    }
    function blockNode(b) {
      if (!b) return null;
      if (text(b.h3)) return el("h3", "block-h3", text(b.h3));
      if (b.p) { const d = el("div", "section-text"); paragraphs(d, b.p); return d; }
      if (b.list) return listNode(b.list, false);
      if (b.steps) return listNode(b.steps, true);
      if (b.table) return tableNode(b.table);
      if (b.img) return figureNode(b.img);
      if (b.demo) return demoNode(b.demo);
      if (b.note) return el("p", "callout", text(b.note));
      return null;
    }
    const extraSections = asList(week.sections).filter(extra => text(extra?.title));
    if (extraSections.length >= 4) {
      const toc = el("nav", "section-toc");
      toc.setAttribute("aria-label", "本期章节目录");
      toc.append(el("span", "toc-label", "本期目录"));
      const tocList = el("div", "toc-links");
      extraSections.forEach((extra, idx) => {
        const sid = "sec-" + (idx + 1);
        const a = el("a", "toc-link", text(extra.title));
        a.href = "#" + sid;
        a.addEventListener("click", e => {
          e.preventDefault();
          const target = document.getElementById(sid);
          if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
        });
        tocList.append(a);
      });
      toc.append(tocList);
      fragment.append(toc);
    }
    extraSections.forEach((extra, idx) => {
      const node = section(text(extra.title));
      node.id = "sec-" + (idx + 1);
      const blocks = [];
      for (const para of asList(extra.text)) blocks.push({ p: para });
      for (const t of asList(extra.tables)) blocks.push({ table: t });
      if (asList(extra.items).length) blocks.push({ list: extra.items });
      for (const b of [...blocks, ...asList(extra.blocks)]) {
        const n = blockNode(b);
        if (n) node.append(n);
      }
      if (node.childElementCount > 1) fragment.append(node);
    });
    const steps = asList(week.next).map(text).filter(Boolean);
    if (steps.length) {
      const next = section("下一步");
      const ul = el("ol", "next-list");
      for (const step of steps) ul.append(el("li", "", step));
      next.append(ul);
      fragment.append(next);
    }
    jumpToTalk.hidden = !text(week.talk);
    if (!jumpToTalk.hidden) {
      const talk = el("section", "section talk");
      talk.id = "current-talk";
      const head = el("div", "section-head");
      const talkHeading = el("h2", "", "组会讲稿");
      talkHeading.tabIndex = -1;
      const copy = el("button", "", "复制讲稿");
      copy.type = "button";
      head.append(talkHeading, copy);
      const body = el("div", "talk-text");
      paragraphs(body, week.talk);
      const feedback = el("p", "copy-status");
      feedback.setAttribute("role", "status");
      copy.addEventListener("click", () => copyTalk(week.talk, copy, feedback, body));
      talk.append(head, body, feedback);
      fragment.append(talk);
    }
    content.replaceChildren(fragment);
    if (changing) {
      status.textContent = "已切换至" + heading;
      window.scrollTo(0, 0);
    }
  }

  function fromLocation() {
    let id = "";
    try { id = decodeURIComponent(location.hash.slice(1).replace(/^week=/, "")); } catch { /* Use the latest entry for malformed links. */ }
    show(byId.has(id) ? id : ordered[0]?.[0]);
  }

  if (ordered.length) {
    navigation();
    select.addEventListener("change", () => { location.hash = encodeURIComponent(select.value); });
    print.hidden = false;
    print.addEventListener("click", () => window.print());
    jumpToTalk.addEventListener("click", () => {
      const talk = document.getElementById("current-talk");
      if (talk) {
        talk.querySelector("h2").focus({ preventScroll: true });
        talk.scrollIntoView({ block: "start" });
      }
    });
    window.addEventListener("hashchange", fromLocation);
    document.querySelector(".skip-link").addEventListener("click", event => {
      event.preventDefault();
      main.focus();
    });
    fromLocation();
  } else {
    document.querySelector(".archive").hidden = true;
    document.querySelector(".mobile-archive").hidden = true;
    content.append(el("p", "empty", "尚无可显示的周报。"));
  }
})();
