/* SPDX-License-Identifier: GPL-2.0 */
/*
 * Copyright (C) 2026 Yuzhii0718
 *
 * All rights reserved.
 *
 * This file is part of the project uboot-airoha-mediatek.
 * You may not use, copy, modify or distribute this file except in compliance with the license agreement.
 */

const LOG_DRAWER_MAX_ENTRIES = 64;

let exportProgressTimer = null;

function setExportProgress(percent, message) {
    const wrap = document.getElementById("log_export_progress");
    const bar = document.getElementById("log_export_bar");
    const status = document.getElementById("log_export_status");
    if (!wrap || !bar || !status) return;

    if (percent === null || percent === undefined) {
        wrap.hidden = true;
        return;
    }
    wrap.hidden = false;
    bar.style.setProperty("--percent",
        Math.max(0, Math.min(100, Math.round(percent))));
    status.textContent = message || "";
    status.classList.remove("red");
}

function ensureLogDrawer() {
    let backdrop = document.getElementById("failsafe_log_backdrop");
    if (backdrop) return backdrop;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.id = "logs_toggle";
    trigger.className = "log-edge-toggle";
    trigger.hidden = true;
    trigger.setAttribute("aria-controls", "failsafe_log_backdrop");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-label", t("logs.open"));
    trigger.textContent = "‹";
    trigger.addEventListener("click", toggleLogDrawer);

    backdrop = document.createElement("div");
    backdrop.id = "failsafe_log_backdrop";
    backdrop.className = "log-backdrop";

    const panel = document.createElement("section");
    panel.className = "log-drawer";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "failsafe_log_title");
    panel.setAttribute("tabindex", "-1");

    const header = document.createElement("header");
    header.className = "log-drawer-header";
    const heading = document.createElement("div");
    const title = document.createElement("h2");
    title.id = "failsafe_log_title";
    title.setAttribute("data-i18n", "logs.title");
    title.textContent = t("logs.title");
    heading.appendChild(title);
    const subtitle = document.createElement("p");
    subtitle.setAttribute("data-i18n", "logs.subtitle");
    subtitle.textContent = t("logs.subtitle");
    heading.appendChild(subtitle);
    header.appendChild(heading);

    const headerActions = document.createElement("div");
    headerActions.className = "log-header-actions";
    const liveStatus = document.createElement("span");
    liveStatus.id = "log_live_status";
    liveStatus.className = "log-live-status";
    headerActions.appendChild(liveStatus);
    const pauseButton = document.createElement("button");
    pauseButton.type = "button";
    pauseButton.id = "log_pause";
    pauseButton.className = "button button-secondary log-pause";
    pauseButton.addEventListener("click", toggleLogPause);
    headerActions.appendChild(pauseButton);
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "log-close";
    closeButton.setAttribute("data-i18n-attr", "aria-label:logs.close");
    closeButton.setAttribute("aria-label", t("logs.close"));
    closeButton.textContent = "×";
    closeButton.addEventListener("click", closeLogDrawer);
    headerActions.appendChild(closeButton);
    header.appendChild(headerActions);
    panel.appendChild(header);

    const filters = document.createElement("div");
    filters.className = "log-filters";
    const levelFilter = document.createElement("select");
    levelFilter.id = "log_level_filter";
    levelFilter.setAttribute("aria-label", t("logs.level.all"));
    [
        ["all", "logs.level.all"],
        ["debug", "logs.level.debug"],
        ["info", "logs.level.info"],
        ["warn", "logs.level.warn"],
        ["error", "logs.level.error"],
        ["success", "logs.level.success"]
    ].forEach(([value, key]) => {
        const option = document.createElement("option");
        option.value = value;
        option.setAttribute("data-i18n", key);
        option.textContent = t(key);
        levelFilter.appendChild(option);
    });
    levelFilter.addEventListener("change", renderLogEvents);
    filters.appendChild(levelFilter);

    const componentFilter = document.createElement("select");
    componentFilter.id = "log_component_filter";
    componentFilter.setAttribute("aria-label", t("logs.module.all"));
    const allModules = document.createElement("option");
    allModules.value = "all";
    allModules.setAttribute("data-i18n", "logs.module.all");
    allModules.textContent = t("logs.module.all");
    componentFilter.appendChild(allModules);
    componentFilter.addEventListener("change", renderLogEvents);
    filters.appendChild(componentFilter);

    const search = document.createElement("input");
    search.type = "search";
    search.id = "log_search";
    search.setAttribute("data-i18n-attr", "placeholder:logs.search");
    search.setAttribute("placeholder", t("logs.search"));
    search.setAttribute("aria-label", t("logs.search"));
    search.addEventListener("input", renderLogEvents);
    filters.appendChild(search);
    panel.appendChild(filters);

    const summary = document.createElement("div");
    summary.id = "log_summary";
    summary.className = "log-summary";
    panel.appendChild(summary);
    const notice = document.createElement("div");
    notice.id = "log_notice";
    notice.className = "log-notice";
    notice.setAttribute("role", "status");
    panel.appendChild(notice);

    const exportProgress = document.createElement("div");
    exportProgress.id = "log_export_progress";
    exportProgress.className = "log-export-progress";
    exportProgress.hidden = true;
    const exportBar = document.createElement("div");
    exportBar.id = "log_export_bar";
    exportBar.className = "bar";
    exportBar.style.setProperty("--percent", 0);
    const exportStatus = document.createElement("p");
    exportStatus.id = "log_export_status";
    exportStatus.className = "settings-status";
    exportProgress.append(exportBar, exportStatus);
    panel.appendChild(exportProgress);

    const list = document.createElement("div");
    list.id = "log_entries";
    list.className = "log-entries";
    list.setAttribute("aria-live", "off");
    panel.appendChild(list);

    const footer = document.createElement("footer");
    footer.className = "log-drawer-footer";
    const followLabel = document.createElement("label");
    followLabel.className = "log-follow";
    const follow = document.createElement("input");
    follow.type = "checkbox";
    follow.id = "log_follow";
    follow.checked = true;
    follow.addEventListener("change", renderLogEvents);
    followLabel.appendChild(follow);
    const followText = document.createElement("span");
    followText.setAttribute("data-i18n", "logs.follow");
    followText.textContent = t("logs.follow");
    followLabel.appendChild(followText);
    footer.appendChild(followLabel);

    const footerActions = document.createElement("div");
    footerActions.className = "log-footer-actions";
    const exportButton = document.createElement("button");
    exportButton.type = "button";
    exportButton.id = "log_export";
    exportButton.className = "button button-secondary";
    exportButton.setAttribute("data-i18n", "logs.export");
    exportButton.textContent = t("logs.export");
    exportButton.addEventListener("click", exportVisibleLogs);
    footerActions.appendChild(exportButton);
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "button button-secondary";
    copyButton.setAttribute("data-i18n", "logs.copy");
    copyButton.textContent = t("logs.copy");
    copyButton.addEventListener("click", copyVisibleLogs);
    footerActions.appendChild(copyButton);
    const clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.className = "button button-warn";
    clearButton.setAttribute("data-i18n", "logs.clear");
    clearButton.textContent = t("logs.clear");
    clearButton.addEventListener("click", clearLogs);
    footerActions.appendChild(clearButton);
    footer.appendChild(footerActions);
    panel.appendChild(footer);

    backdrop.appendChild(panel);
    backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) closeLogDrawer();
    });
    document.body.appendChild(trigger);
    document.body.appendChild(backdrop);

    APP_STATE.logs = {
        open: false,
        paused: false,
        loading: false,
        lastSeq: 0,
        entries: [],
        truncated: false,
        hasOlder: false,
        error: "",
        timer: null,
        trigger: null,
        generation: 0
    };
    return backdrop;
}

function openLogDrawer() {
    const backdrop = ensureLogDrawer();
    const state = APP_STATE.logs;
    state.trigger = document.getElementById("logs_toggle");
    state.open = true;
    state.paused = false;
    backdrop.classList.add("is-open");
    state.trigger?.classList.add("is-open");
    if (state.trigger) {
        state.trigger.textContent = "›";
        state.trigger.setAttribute("aria-label", t("logs.close"));
    }
    state.trigger?.classList.add("active");
    state.trigger?.setAttribute("aria-expanded", "true");
    document.addEventListener("keydown", handleLogDrawerKey);
    renderLogEvents();
    pollLogEvents(!state.lastSeq);
    if (!state.timer) state.timer = window.setInterval(pollLogEvents, 1000);
    backdrop.querySelector(".log-close")?.focus();
}

function closeLogDrawer() {
    const state = APP_STATE.logs;
    const backdrop = document.getElementById("failsafe_log_backdrop");
    if (!state || !backdrop) return;
    state.open = false;
    state.generation++;
    state.loading = false;
    if (state.timer) {
        window.clearInterval(state.timer);
        state.timer = null;
    }
    backdrop.classList.remove("is-open");
    state.trigger?.classList.remove("is-open");
    if (state.trigger) {
        state.trigger.textContent = "‹";
        state.trigger.setAttribute("aria-label", t("logs.open"));
    }
    state.trigger?.classList.remove("active");
    state.trigger?.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", handleLogDrawerKey);
    state.trigger?.focus();
}

function toggleLogDrawer() {
    if (APP_STATE.logs?.open) closeLogDrawer();
    else openLogDrawer();
}

function handleLogDrawerKey(event) {
    const state = APP_STATE.logs;
    if (!state?.open) return;
    if (event.key === "Escape") {
        event.preventDefault();
        closeLogDrawer();
        return;
    }
    if (event.key !== "Tab") return;

    const panel = document.querySelector("#failsafe_log_backdrop .log-drawer");
    const focusable = panel && Array.from(panel.querySelectorAll(
        "button:not([disabled]), input:not([disabled]), select:not([disabled])"
    ));
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

function toggleLogPause() {
    const state = APP_STATE.logs;
    if (!state) return;
    state.paused = !state.paused;
    renderLogEvents();
    if (!state.paused) pollLogEvents();
}

async function pollLogEvents(initial) {
    const state = APP_STATE.logs;
    if (!state?.open || state.paused || state.loading) return;
    state.loading = true;
    const previousError = state.error;
    let changed = false;
    const generation = state.generation;
    try {
        const after = initial ? 0 : state.lastSeq;
        const request = new FormData();
        request.append("after", String(after));
        request.append("limit", "24");
        const response = await fetch("/logs/poll", {
            method: "POST",
            body: request,
            cache: "no-store"
        });
        if (!response.ok) throw new Error(`${t("logs.load.error")}: HTTP ${response.status}`);
        const data = await response.json();
        if (generation !== state.generation || !state.open) return;
        if (!Array.isArray(data.entries) || !Number.isFinite(data.latest))
            throw new Error(t("logs.load.error"));
        if (state.error) {
            state.error = "";
            changed = true;
        }

        if (data.truncated) {
            const recentEntries = data.entries.slice(-LOG_DRAWER_MAX_ENTRIES);
            const hasOlder = !!data.has_older;
            changed = changed || !state.truncated ||
                recentEntries.length !== state.entries.length ||
                state.hasOlder !== hasOlder ||
                recentEntries.some((entry, index) =>
                    entry.seq !== state.entries[index]?.seq);
            state.entries = recentEntries;
            state.truncated = true;
            state.hasOlder = hasOlder;
        } else {
            const known = new Set(state.entries.map((entry) => entry.seq));
            for (const entry of data.entries) {
                if (!known.has(entry.seq)) {
                    state.entries.push(entry);
                    changed = true;
                }
            }
            if (state.entries.length > LOG_DRAWER_MAX_ENTRIES) {
                state.entries.splice(0, state.entries.length - LOG_DRAWER_MAX_ENTRIES);
                changed = true;
            }
            if (initial) {
                changed = changed || state.hasOlder !== !!data.has_older;
                state.hasOlder = !!data.has_older;
            }
        }
        if (data.entries.length)
            state.lastSeq = data.entries[data.entries.length - 1].seq;
        else
            state.lastSeq = Math.max(state.lastSeq, data.latest);
    } catch (error) {
        if (generation !== state.generation || !state.open) return;
        state.error = error instanceof Error ? error.message : String(error);
        changed = state.error !== previousError;
    } finally {
        if (generation !== state.generation) return;
        state.loading = false;
        if (changed) {
            renderLogEvents();
        } else {
            const liveStatus = document.getElementById("log_live_status");
            if (liveStatus && !state.paused)
                liveStatus.textContent = t("logs.live");
        }
    }
}

async function loadOlderLogs() {
    const state = APP_STATE.logs;
    if (!state?.open || state.loading || !state.hasOlder || !state.entries.length)
        return;

    state.loading = true;
    state.error = "";
    const generation = state.generation;
    const before = state.entries[0].seq;
    renderLogEvents();
    try {
        const request = new FormData();
        request.append("before", String(before));
        request.append("limit", "24");
        const response = await fetch("/logs/poll", {
            method: "POST",
            body: request,
            cache: "no-store"
        });
        if (!response.ok) throw new Error(`${t("logs.load.error")}: HTTP ${response.status}`);
        const data = await response.json();
        if (generation !== state.generation || !state.open) return;
        if (!Array.isArray(data.entries) || !Number.isFinite(data.latest))
            throw new Error(t("logs.load.error"));

        const known = new Set(state.entries.map((entry) => entry.seq));
        const older = data.entries.filter((entry) => !known.has(entry.seq));
        state.entries = older.concat(state.entries).slice(-LOG_DRAWER_MAX_ENTRIES);
        state.hasOlder = !!data.has_older;
        state.truncated = state.truncated || !!data.truncated;
    } catch (error) {
        if (generation !== state.generation || !state.open) return;
        state.error = error instanceof Error ? error.message : String(error);
    } finally {
        if (generation !== state.generation) return;
        state.loading = false;
        renderLogEvents();
    }
}

function visibleLogEntries() {
    const state = APP_STATE.logs;
    const level = document.getElementById("log_level_filter")?.value || "all";
    const component = document.getElementById("log_component_filter")?.value || "all";
    const query = (document.getElementById("log_search")?.value || "").trim().toLowerCase();
    return (state?.entries || []).filter((entry) =>
        (level === "all" || entry.level === level) &&
        (component === "all" || entry.component === component) &&
        (!query || `${entry.component} ${entry.event} ${entry.message}`.toLowerCase().includes(query))
    );
}

function updateLogComponents() {
    const select = document.getElementById("log_component_filter");
    const state = APP_STATE.logs;
    if (!select || !state) return;
    const selected = select.value || "all";
    const components = [...new Set(state.entries.map((entry) => entry.component))].sort();
    select.replaceChildren();
    const all = document.createElement("option");
    all.value = "all";
    all.setAttribute("data-i18n", "logs.module.all");
    all.textContent = t("logs.module.all");
    select.appendChild(all);
    for (const component of components) {
        const option = document.createElement("option");
        option.value = component;
        option.textContent = component;
        select.appendChild(option);
    }
    select.value = components.includes(selected) ? selected : "all";
}

function formatLogUptime(value) {
    const milliseconds = Math.max(0, Number(value) || 0);
    const hours = Math.floor(milliseconds / 3600000);
    const minutes = Math.floor(milliseconds / 60000) % 60;
    const seconds = Math.floor(milliseconds / 1000) % 60;
    const millis = milliseconds % 1000;
    return `${t("logs.time.prefix")}${String(hours).padStart(2, "0")}:` +
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.` +
        String(millis).padStart(3, "0");
}

function renderLogEvents() {
    const state = APP_STATE.logs;
    const list = document.getElementById("log_entries");
    if (!state || !list) return;
    updateLogComponents();

    const visible = visibleLogEntries();
    const expanded = new Set(Array.from(list.querySelectorAll("details[open]"))
        .map((item) => item.dataset.seq));
    const errorCount = state.entries.filter((entry) => entry.level === "error").length;
    const warnCount = state.entries.filter((entry) => entry.level === "warn").length;
    const summary = document.getElementById("log_summary");
    if (summary) {
        summary.textContent = `${state.entries.length} ${t("logs.count")} · ` +
            `${t("logs.level.error")}: ${errorCount} · ${t("logs.level.warn")}: ${warnCount}`;
    }
    const notice = document.getElementById("log_notice");
    if (notice) {
        notice.textContent = state.error || (state.truncated ? t("logs.truncated") : "");
        notice.classList.toggle("is-error", !!state.error);
        notice.classList.toggle("is-visible", !!state.error || state.truncated);
    }
    const pauseButton = document.getElementById("log_pause");
    if (pauseButton) {
        pauseButton.textContent = state.paused ? t("logs.resume") : t("logs.pause");
        pauseButton.setAttribute("aria-pressed", state.paused ? "true" : "false");
    }
    const liveStatus = document.getElementById("log_live_status");
    if (liveStatus) {
        liveStatus.textContent = state.paused ? t("logs.pause") :
            (state.loading ? t("logs.loading") : t("logs.live"));
        liveStatus.classList.toggle("is-paused", state.paused);
    }

    const follow = document.getElementById("log_follow")?.checked;
    const shouldFollow = follow && list.scrollTop + list.clientHeight >= list.scrollHeight - 48;
    list.replaceChildren();
    if (state.hasOlder) {
        const olderButton = document.createElement("button");
        olderButton.type = "button";
        olderButton.className = "log-load-older";
        olderButton.disabled = state.loading;
        olderButton.setAttribute("data-i18n", "logs.load.older");
        olderButton.textContent = t("logs.load.older");
        olderButton.addEventListener("click", loadOlderLogs);
        list.appendChild(olderButton);
    }
    if (!visible.length) {
        const empty = document.createElement("p");
        empty.className = "log-empty";
        empty.textContent = state.error ? state.error : t("logs.empty");
        list.appendChild(empty);
    } else {
        for (const entry of visible) {
            const item = document.createElement("details");
            item.className = `log-entry level-${entry.level}`;
            item.dataset.seq = String(entry.seq);
            item.open = expanded.has(item.dataset.seq);
            const summaryLine = document.createElement("summary");
            const level = document.createElement("span");
            level.className = "log-level";
            level.textContent = t(`logs.level.${entry.level}`, entry.level);
            summaryLine.appendChild(level);
            const timestamp = document.createElement("time");
            timestamp.className = "log-time";
            timestamp.textContent = formatLogUptime(entry.uptime_ms);
            timestamp.dateTime = `PT${Math.floor(entry.uptime_ms / 1000)}S`;
            summaryLine.appendChild(timestamp);
            const component = document.createElement("span");
            component.className = "log-component";
            component.textContent = entry.component;
            summaryLine.appendChild(component);
            summaryLine.appendChild(document.createTextNode(entry.message));
            item.appendChild(summaryLine);

            const detail = document.createElement("dl");
            detail.className = "log-entry-detail";
            [
                [t("logs.detail.sequence"), entry.seq],
                [t("logs.detail.event"), entry.event],
                [t("logs.detail.component"), entry.component],
                [t("logs.detail.message"), entry.message]
            ].forEach(([label, value]) => {
                const term = document.createElement("dt");
                term.textContent = label;
                const description = document.createElement("dd");
                description.textContent = String(value ?? "");
                detail.append(term, description);
            });
            item.appendChild(detail);
            list.appendChild(item);
        }
    }
    if (shouldFollow) list.scrollTop = list.scrollHeight;
}

function logsToText(entries) {
    return entries.map((entry) =>
        `${formatLogUptime(entry.uptime_ms)} ${entry.level.toUpperCase()} ` +
        `[${entry.component}/${entry.event}] ${entry.message}`
    ).join("\n");
}

function zipCrc32(bytes) {
    const table = new Uint32Array(256);
    for (let i = 0; i < table.length; i++) {
        let value = i;
        for (let bit = 0; bit < 8; bit++)
            value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
        table[i] = value >>> 0;
    }

    let crc = 0xffffffff;
    for (const byte of bytes)
        crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function createZipArchive(files) {
    const encoder = new TextEncoder();
    const now = new Date();
    const year = Math.max(1980, Math.min(2107, now.getFullYear()));
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) |
        Math.floor(now.getSeconds() / 2);
    const dosDate = ((year - 1980) << 9) | ((now.getMonth() + 1) << 5) |
        now.getDate();
    const localParts = [];
    const centralParts = [];
    let localOffset = 0;
    let centralSize = 0;

    for (const file of files) {
        const name = encoder.encode(file.name);
        const data = encoder.encode(file.content);
        const crc = zipCrc32(data);
        const localHeader = new Uint8Array(30 + name.length);
        const localView = new DataView(localHeader.buffer);
        localView.setUint32(0, 0x04034b50, true);
        localView.setUint16(4, 20, true);
        localView.setUint16(6, 0x0800, true);
        localView.setUint16(8, 0, true);
        localView.setUint16(10, dosTime, true);
        localView.setUint16(12, dosDate, true);
        localView.setUint32(14, crc, true);
        localView.setUint32(18, data.length, true);
        localView.setUint32(22, data.length, true);
        localView.setUint16(26, name.length, true);
        localView.setUint16(28, 0, true);
        localHeader.set(name, 30);
        localParts.push(localHeader, data);

        const centralHeader = new Uint8Array(46 + name.length);
        const centralView = new DataView(centralHeader.buffer);
        centralView.setUint32(0, 0x02014b50, true);
        centralView.setUint16(4, 20, true);
        centralView.setUint16(6, 20, true);
        centralView.setUint16(8, 0x0800, true);
        centralView.setUint16(10, 0, true);
        centralView.setUint16(12, dosTime, true);
        centralView.setUint16(14, dosDate, true);
        centralView.setUint32(16, crc, true);
        centralView.setUint32(20, data.length, true);
        centralView.setUint32(24, data.length, true);
        centralView.setUint16(28, name.length, true);
        centralView.setUint16(30, 0, true);
        centralView.setUint16(32, 0, true);
        centralView.setUint16(34, 0, true);
        centralView.setUint16(36, 0, true);
        centralView.setUint32(38, 0, true);
        centralView.setUint32(42, localOffset, true);
        centralHeader.set(name, 46);
        centralParts.push(centralHeader);

        localOffset += localHeader.length + data.length;
        centralSize += centralHeader.length;
    }

    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, localOffset, true);
    endView.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, end], {
        type: "application/zip"
    });
}

function getCachedConsoleOutput() {
    try {
        return sessionStorage.getItem("failsafe_console_output") || "";
    } catch (error) { }
    return "";
}

function mergeConsoleOutput(history, pending) {
    if (!history) return pending;
    if (!pending) return history;
    if (history.endsWith(pending)) return history;
    return history + pending;
}

async function fetchConsoleSnapshot() {
    const form = new FormData();
    try {
        const token = localStorage.getItem("failsafe_console_token");
        if (token) form.append("token", token);
    } catch (error) { }

    try {
        const response = await fetch("/console/snapshot", {
            method: "POST",
            body: form,
            cache: "no-store"
        });
        if (response.ok) {
            const payload = await response.json();
            if (payload && typeof payload.data === "string") {
                const cachedOutput = getCachedConsoleOutput();
                return {
                    ok: true, status: response.status,
                    data: mergeConsoleOutput(cachedOutput, payload.data),
                    overflow: payload.overflow === true, fallback: false
                };
            }
        } else {
            return { ok: false, status: response.status, data: "", fallback: true };
        }
    } catch (error) { }

    /* Preserve output already drained by /console/poll in this tab. */
    return {
        ok: false, status: 0, data: getCachedConsoleOutput(), fallback: true
    };
}

async function fetchExportJson(url) {
    try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) return { ok: false, status: response.status, data: null };
        return { ok: true, status: response.status, data: await response.json() };
    } catch (error) {
        return { ok: false, status: 0, data: null };
    }
}

async function fetchExportText(url) {
    try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) return { ok: false, status: response.status, text: "" };
        return { ok: true, status: response.status, text: await response.text() };
    } catch (error) {
        return { ok: false, status: 0, text: "" };
    }
}

function exportJsonValue(result) {
    return result.ok ? result.data :
        { error: result.status ? `HTTP ${result.status}` : "unavailable" };
}

function addExportFile(files, manifest, name, content, source, result) {
    files.push({ name, content });
    manifest.files.push(name);
    manifest.sources[name] = {
        source,
        ok: result ? !!result.ok : true,
        status: result && result.status ? result.status : "ok"
    };
}

async function exportVisibleLogs() {
    const state = APP_STATE.logs;
    const exportButton = document.getElementById("log_export");
    if (exportButton) exportButton.disabled = true;

    try {
        if (exportProgressTimer) {
            window.clearTimeout(exportProgressTimer);
            exportProgressTimer = null;
        }
        setExportProgress(0,
            t("logs.export.progress.sysinfo", "Reading device information..."));

        /* /sysinfo only exists when WEBUI_FAILSAFE_ADVANCED is enabled. */
        const sysinfoPayload = await ensureSysInfoLoaded();
        const sysinfo = sysinfoPayload || {};

        setExportProgress(5,
            t("logs.export.progress.console", "Capturing console output..."));
        const snapshot = await fetchConsoleSnapshot();
        let consoleOutput = snapshot.data;
        if (!consoleOutput)
            consoleOutput = `${t("logs.export.console.empty")}\n`;

        /* Read-only endpoints only: export must never change device state. */
        const sourceRequests = [
            fetchExportText("/env/list"),
            fetchExportText("/env/size"),
            fetchExportJson("/sysinfo/nand"),
            fetchExportJson("/flash/info"),
            fetchExportJson("/flash/layouts"),
            fetchExportJson("/simg/info"),
            fetchExportJson("/simg/badblocks"),
            fetchExportJson("/ubi/info"),
            fetchExportJson("/ubi/volumes"),
            fetchExportJson("/ubi/mtd_list"),
            fetchExportText("/version"),
            fetchExportText("/atfversion")
        ];
        let sourcesDone = 0;
        const sourceStatus = () =>
            t("logs.export.progress.sources", "Collecting diagnostics ($1/$2)...")
                .replace("$1", sourcesDone)
                .replace("$2", sourceRequests.length);
        setExportProgress(15, sourceStatus());

        const [envResult, envSize, nand, flashInfo, flashLayouts,
               simgInfo, simgBadBlocks, ubiInfo, ubiVolumes, ubiMtd,
               versionText, atfVersion] = await Promise.all(
            sourceRequests.map((request) => request.then((result) => {
                sourcesDone++;
                setExportProgress(
                    15 + Math.round(sourcesDone / sourceRequests.length * 70),
                    sourceStatus());
                return result;
            }))
        );
        setExportProgress(85,
            t("logs.export.progress.pack", "Building archive..."));

        const generatedAt = new Date().toISOString();
        const visible = visibleLogEntries();
        const soc = sanitizeFilenameComponent(sysinfo.soc) || "unknown-soc";
        const board = sanitizeFilenameComponent(sysinfo.board?.model) || "unknown-board";

        const files = [];
        const manifest = {
            generated_at: generatedAt,
            ui: {
                page: APP_STATE.page || "",
                log_entries: state ? state.entries.length : 0,
                exported_entries: visible.length,
                sysinfo_available: !!sysinfoPayload
            },
            console: {
                overflow: snapshot.overflow === true,
                fallback: snapshot.fallback === true
            },
            files: [],
            sources: {}
        };

        addExportFile(files, manifest, "events.json",
            `${JSON.stringify(visible, null, 2)}\n`,
            "visible log entries from /logs/poll", { ok: true });
        addExportFile(files, manifest, "console.log", consoleOutput,
            "/console/snapshot", snapshot);

        addExportFile(files, manifest, "env.txt",
            (envResult.ok ? envResult.text : `# ${envResult.status || "unavailable"}\n`),
            "/env/list", envResult);

        addExportFile(files, manifest, "system.json",
            `${JSON.stringify({
                generated_at: generatedAt,
                summary: {
                    soc: sysinfo.soc || "",
                    board: sysinfo.board || {},
                    ram: sysinfo.ram || {},
                    boot: sysinfo.boot || {},
                    build_variant: sysinfo.build_variant || "",
                    fip_size: sysinfo.fip_size ?? null,
                    atf: sysinfo.atf === true,
                    env_size: envSize.text.trim()
                },
                versions: {
                    u_boot: versionText.ok ? versionText.text.trim() :
                        `HTTP ${versionText.status}`,
                    boot_chain: atfVersion.ok ? atfVersion.text.trim() :
                        `HTTP ${atfVersion.status}`
                }
            }, null, 2)}\n`,
            "/sysinfo, /env/size, /version, /atfversion",
            { ok: versionText.ok && atfVersion.ok && envSize.ok,
              status: versionText.status || atfVersion.status || envSize.status });

        addExportFile(files, manifest, "storage.json",
            `${JSON.stringify({
                generated_at: generatedAt,
                summary: {
                    nand: nand.data?.nand || null,
                    mmc: flashInfo.data?.mmc || null,
                    mtd: flashInfo.data?.mtd || null
                },
                flash: {
                    info: exportJsonValue(flashInfo),
                    layouts: exportJsonValue(flashLayouts)
                },
                simg: {
                    info: exportJsonValue(simgInfo),
                    badblocks: exportJsonValue(simgBadBlocks)
                },
                ubi: {
                    info: exportJsonValue(ubiInfo),
                    volumes: exportJsonValue(ubiVolumes),
                    mtd_list: exportJsonValue(ubiMtd)
                }
            }, null, 2)}\n`,
            "/sysinfo/nand, /flash/info, /flash/layouts, " +
            "/simg/info, /simg/badblocks, " +
            "/ubi/info, /ubi/volumes, /ubi/mtd_list",
            { ok: nand.ok && flashInfo.ok && flashLayouts.ok &&
                  simgInfo.ok && simgBadBlocks.ok &&
                  ubiInfo.ok && ubiVolumes.ok && ubiMtd.ok,
              status: nand.status || flashInfo.status || flashLayouts.status ||
                      simgInfo.status || simgBadBlocks.status ||
                      ubiInfo.status || ubiVolumes.status || ubiMtd.status });

        /* Written last so it can enumerate every file above. */
        addExportFile(files, manifest, "manifest.json",
            `${JSON.stringify(manifest, null, 2)}\n`,
            "local", { ok: true });

        setExportProgress(90,
            t("logs.export.progress.pack", "Building archive..."));
        const blob = createZipArchive(files);
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `diagnosis_${soc}_${board}_${getNowYYYYMMDDHHMM()}.zip`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setExportProgress(100,
            t("logs.export.progress.done", "Export ready."));
        exportProgressTimer = window.setTimeout(() => setExportProgress(null), 2000);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
        setExportProgress(null);
        const detail = error instanceof Error ? error.message : String(error);
        if (state) {
            state.error = `${t("logs.export.error")}: ${detail}`;
            renderLogEvents();
        } else
            console.error(`${t("logs.export.error")}: ${detail}`);
    } finally {
        if (exportButton) exportButton.disabled = false;
    }
}

async function copyVisibleLogs() {
    const content = logsToText(visibleLogEntries());
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(content);
        } else {
            const textarea = document.createElement("textarea");
            textarea.value = content;
            textarea.setAttribute("readonly", "");
            textarea.style.position = "fixed";
            textarea.style.opacity = "0";
            document.body.appendChild(textarea);
            textarea.select();
            const copied = document.execCommand("copy");
            textarea.remove();
            if (!copied) throw new Error("Clipboard unavailable");
        }
    } catch (error) {
        APP_STATE.logs.error = `${t("logs.copy.error")}: ${String(error)}`;
        renderLogEvents();
    }
}

async function clearLogs() {
    const state = APP_STATE.logs;
    if (!state || !window.confirm(t("logs.clear.confirm"))) return;
    state.generation++;
    const generation = state.generation;
    state.loading = true;
    renderLogEvents();
    try {
        const response = await fetch("/logs/clear", { method: "POST" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const result = await response.json();
        if (result.ok !== true) throw new Error("Invalid response");
        if (generation !== state.generation) return;
        state.entries = [];
        state.truncated = false;
        state.hasOlder = false;
        state.error = "";
    } catch (error) {
        if (generation !== state.generation) return;
        state.error = `${t("logs.load.error")}: ${String(error)}`;
    } finally {
        if (generation !== state.generation) return;
        state.loading = false;
        renderLogEvents();
    }
}

ensureLogDrawer();
