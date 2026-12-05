/* SPDX-License-Identifier: GPL-2.0 */
/*
 * Copyright (C) 2026 Yuzhii0718
 *
 * All rights reserved.
 *
 * This file is part of the project bl-mt798x-dhcpd
 * You may not use, copy, modify or distribute this file except in compliance with the license agreement.
 */

(function () {
    "use strict";

    const SETTINGS_STATUS_ID = "settings_status";
    const ACCENT_HOST_ID = "settings_accent_host";
    const MTD_SECTION_ID = "set_mtd_section";
    const MTD_SELECT_ID = "set_mtd_layout";
    const MTD_CUSTOM_ROW_ID = "set_mtd_custom_row";
    const MTD_CUSTOM_LABEL = "custom";
    const MTD_CUSTOM_ENV = "mtd_layout_custom";
    const GLBTN_KEY_ID = "set_glbtn_key";
    const GLBTN_KEY_ENV = "glbtn_key";
    const GLBTN_DISABLED_VALUE = "none";
    const GLBTN_OPTIONS_ID = "set_glbtn_options";
    const GLBTN_DISCOVERY_STATUS_ID = "set_glbtn_discovery_status";
    const GLBTN_MAX_KEYS = 8;

    let lastEnvSnapshot = {};
    let hasMtdCustomLayout = false;

    function setStatus(message) {
        const el = document.getElementById(SETTINGS_STATUS_ID);
        if (el) el.textContent = message || "";
    }

    function parseEnvList(text) {
        const map = Object.create(null);
        if (!text) return map;
        for (const line of text.split("\n")) {
            const idx = line.indexOf("=");
            if (idx <= 0) continue;
            const key = line.substring(0, idx);
            const value = line.substring(idx + 1);
            map[key] = value;
        }
        return map;
    }

    function applyCurrentValues(envMap) {
        for (const node of document.querySelectorAll("[data-env]")) {
            const name = node.getAttribute("data-env");
            if (!name) continue;
            const value = envMap[name];
            node.value = value === undefined ? "" : value;
        }
        for (const select of document.querySelectorAll("[data-switch-control]"))
            updateSettingSwitch(select);
    }

    function snapshotCurrentValues() {
        const snapshot = Object.create(null);
        for (const node of document.querySelectorAll("[data-env]")) {
            const name = node.getAttribute("data-env");
            if (!name) continue;
            snapshot[name] = (node.value || "").trim();
        }
        return snapshot;
    }

    function syncMtdCustomVisibility() {
        const select = document.getElementById(MTD_SELECT_ID);
        const row = document.getElementById(MTD_CUSTOM_ROW_ID);
        if (!select || !row) return;
        row.style.display = "";
    }

    function bindMtdLayoutChange() {
        const select = document.getElementById(MTD_SELECT_ID);
        if (!select || select.dataset.mtdbound === "1") return;
        select.dataset.mtdbound = "1";
    }

    function setGlbtnDiscoveryStatus(message) {
        const status = document.getElementById(GLBTN_DISCOVERY_STATUS_ID);
        if (!status) return;
        status.textContent = message || "";
        status.hidden = !message;
    }

    function syncGlbtnKey(input, options) {
        const selected = Array.from(options.querySelectorAll(
            'input[type="checkbox"]:checked'))
            .map((checkbox) => checkbox.value)
            .join(",");
        /* All unchecked disables button checking. */
        input.value = selected || GLBTN_DISABLED_VALUE;
    }

    async function populateGlbtnButtons() {
        const input = document.getElementById(GLBTN_KEY_ID);
        const options = document.getElementById(GLBTN_OPTIONS_ID);
        const label = document.getElementById("set_glbtn_key_label");
        if (!input || !options) return;

        options.hidden = true;
        options.replaceChildren();
        input.hidden = false;
        if (label) label.htmlFor = GLBTN_KEY_ID;
        setGlbtnDiscoveryStatus("");

        try {
            const response = await fetch("/buttons", {
                method: "GET",
                cache: "no-store"
            });
            if (!response.ok)
                throw new Error("HTTP " + response.status);

            const labels = await response.json();
            if (!Array.isArray(labels) ||
                labels.some((label) => typeof label !== "string"))
                throw new Error("Invalid button list");

            const uniqueLabels = [];
            const seen = new Set();
            for (const label of labels) {
                const normalized = label.trim();
                const key = normalized.toLowerCase();
                if (!normalized || normalized.includes(",") || seen.has(key))
                    continue;
                seen.add(key);
                uniqueLabels.push(normalized);
            }

            const rawValue = (input.value || "").trim();
            const disabled = rawValue.toLowerCase() === GLBTN_DISABLED_VALUE;
            const selected = new Map();
            for (const value of (disabled ? "" : rawValue).split(",")) {
                const label = value.trim();
                if (label && !selected.has(label.toLowerCase()))
                    selected.set(label.toLowerCase(), label);
            }
            const available = new Set(uniqueLabels.map((label) =>
                label.toLowerCase()));
            const savedOnly = Array.from(selected.values()).filter((label) =>
                !available.has(label.toLowerCase()));
            const allLabels = uniqueLabels.concat(savedOnly);

            if (!allLabels.length) {
                setGlbtnDiscoveryStatus(
                    t("settings.glbtn.discovery_empty",
                        "No device-tree buttons found. Enter labels manually."));
                return;
            }

            for (const label of allLabels) {
                const item = document.createElement("label");
                item.className = "glbtn-option";
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.value = label;
                checkbox.checked = selected.has(label.toLowerCase());
                checkbox.addEventListener("change", () => {
                    if (checkbox.checked) {
                        const checked = Array.from(options.querySelectorAll(
                            'input[type="checkbox"]:checked'));
                        if (checked.length > GLBTN_MAX_KEYS) {
                            checkbox.checked = false;
                            setGlbtnDiscoveryStatus(t(
                                "settings.glbtn.max_keys",
                                "Select up to 8 buttons."));
                            return;
                        }
                    }
                    setGlbtnDiscoveryStatus("");
                    syncGlbtnKey(input, options);
                });
                const text = document.createElement("span");
                text.textContent = label;
                if (savedOnly.includes(label)) {
                    const saved = document.createElement("span");
                    saved.className = "glbtn-option-note";
                    saved.textContent = t("settings.glbtn.saved",
                        "(saved)");
                    text.appendChild(saved);
                }
                item.append(checkbox, text);
                options.appendChild(item);
            }

            if (disabled)
                setGlbtnDiscoveryStatus(t("settings.glbtn.disabled",
                    "Button checking is disabled (glbtn_key=none)."));
            options.hidden = false;
            input.hidden = true;
            if (label) label.removeAttribute("for");
        } catch (error) {
            setGlbtnDiscoveryStatus(
                t("settings.glbtn.discovery_error",
                    "Button discovery failed; enter labels manually.") +
                " " + (error && error.message ? error.message : String(error)));
        }
    }

    async function populateMtdLayouts() {
        const select = document.getElementById(MTD_SELECT_ID);
        const section = document.getElementById(MTD_SECTION_ID);
        if (!select) return;
        let text = "";
        try {
            const response = await fetch("/getmtdlayout", { method: "GET", cache: "no-store" });
            if (!response.ok) return;
            text = (await response.text()).trim();
        } catch { return; }

        if (!text || text === "error") return;

        /* Show the MTD section for any valid response */
        if (section) section.style.display = "";

        const parts = text.split(";");
        /* parts[0] = current layout label, parts[1..] = available layouts */
        const previousValue = select.value;
        select.options.length = 0;

        const blank = document.createElement("option");
        blank.value = "";
        blank.textContent = t("settings.value.default", "Default");
        select.appendChild(blank);

        const labels = parts.slice(1).filter((s) => s.length > 0 && s !== MTD_CUSTOM_LABEL);
        if (hasMtdCustomLayout && !labels.includes(MTD_CUSTOM_LABEL))
            labels.push(MTD_CUSTOM_LABEL);

        for (const name of labels) {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            select.appendChild(opt);
        }

        if (previousValue) select.value = previousValue;
        syncMtdCustomVisibility();
    }

    function buildAccentControls() {
        const host = document.getElementById(ACCENT_HOST_ID);
        if (!host || host.dataset.rendered === "1") return;
        if (typeof appendAccentControls !== "function") return;

        appendAccentControls(host);
        host.dataset.rendered = "1";

        if (typeof applyI18n === "function") applyI18n(host);
    }

    function ipToInt(ip) {
        if (!ip) return null;
        const parts = ip.split(".");
        if (parts.length !== 4) return null;
        let n = 0;
        for (const p of parts) {
            const v = parseInt(p, 10);
            if (!Number.isFinite(v) || v < 0 || v > 255 || String(v) !== p.trim())
                return null;
            n = (n << 8) | v;
        }
        return n >>> 0;
    }

    function intToIp(n) {
        return [(n >>> 24) & 0xff, (n >>> 16) & 0xff,
                (n >>> 8) & 0xff, n & 0xff].join(".");
    }

    function syncServerIp() {
        const ipInput = document.getElementById("set_ipaddr");
        const nmInput = document.getElementById("set_netmask");
        const srvInput = document.getElementById("set_serverip");
        if (!ipInput || !nmInput || !srvInput) return;

        const ip = ipToInt((ipInput.value || "").trim());
        const nm = ipToInt((nmInput.value || "").trim());
        if (ip === null || nm === null) return;

        const net = (ip & nm) >>> 0;
        const hostMax = (~nm) >>> 0;
        if (hostMax < 2) return;

        const ipHost = (ip & ~nm) >>> 0;
        const cur = ipToInt((srvInput.value || "").trim());
        if (cur !== null) {
            const curNet = (cur & nm) >>> 0;
            const curHost = (cur & ~nm) >>> 0;
            if (curNet === net && curHost !== 0 &&
                curHost !== hostMax && curHost !== ipHost)
                return;
        }

        let host = hostMax - 1;
        if (host === ipHost) host = hostMax > 2 ? hostMax - 2 : 1;
        if (host < 1) host = 1;

        srvInput.value = intToIp((net | host) >>> 0);
    }

    function bindNetworkSync() {
        const ipInput = document.getElementById("set_ipaddr");
        const nmInput = document.getElementById("set_netmask");
        const inputs = [ipInput, nmInput];
        for (const el of inputs) {
            if (!el || el.dataset.netbound === "1") continue;
            el.dataset.netbound = "1";
            el.addEventListener("input", syncServerIp);
            el.addEventListener("blur", syncServerIp);
        }
    }

    function bindDarkVariantControl() {
        const select = document.getElementById("settings_dark_variant");
        if (!select || select.dataset.bound === "1") return;
        select.dataset.bound = "1";
        select.addEventListener("change", () => {
            const value = select.value || "";
            if (typeof applyDarkVariant === "function") {
                applyDarkVariant(value, { persistLocal: true });
            }
            if (typeof saveDarkVariant === "function") {
                saveDarkVariant(value);
            }
        });
    }

    function updateSettingSwitch(select) {
        const group = select.nextElementSibling;
        if (!group || !group.classList.contains("setting-switch")) return;

        const options = Array.from(group.querySelectorAll('[role="radio"]'));
        let selectedIndex = options.findIndex((option) =>
            option.dataset.value === select.value);
        if (selectedIndex < 0)
            selectedIndex = Math.max(0, Array.from(select.options)
                .findIndex((option) => option.value === ""));

        group.dataset.value = select.value;
        group.style.setProperty("--switch-index", String(selectedIndex));
        options.forEach((option, index) => {
            const selected = index === selectedIndex;
            option.setAttribute("aria-checked", String(selected));
            option.tabIndex = selected ? 0 : -1;
        });
    }

    function buildSettingSwitches() {
        for (const select of document.querySelectorAll(
            'select[data-type="bool"], #settings_dark_variant')) {
            if (select.dataset.switchControl === "1") continue;

            const field = select.closest(".field, .control-row");
            const label = field && field.querySelector("label, [data-i18n]");
            if (!field || !label) continue;

            const group = document.createElement("div");
            group.className = "setting-switch";
            group.setAttribute("role", "radiogroup");
            group.dataset.optionCount = String(select.options.length);
            if (!label.id) label.id = `${select.id}_label`;
            group.setAttribute("aria-labelledby", label.id);

            for (const option of select.options) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "setting-switch-option";
                button.setAttribute("role", "radio");
                button.dataset.value = option.value;
                const translationKey = option.getAttribute("data-i18n");
                if (translationKey) button.setAttribute("data-i18n", translationKey);
                button.textContent = option.textContent;
                button.addEventListener("click", () => {
                    select.value = option.value;
                    select.dispatchEvent(new Event("change", { bubbles: true }));
                    updateSettingSwitch(select);
                });
                button.addEventListener("keydown", (event) => {
                    const current = Array.from(group.querySelectorAll('[role="radio"]'))
                        .indexOf(button);
                    let next = current;
                    if (event.key === "ArrowRight" || event.key === "ArrowDown")
                        next = (current + 1) % select.options.length;
                    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
                        next = (current + select.options.length - 1) % select.options.length;
                    else if (event.key === "Home")
                        next = 0;
                    else if (event.key === "End")
                        next = select.options.length - 1;
                    else
                        return;

                    event.preventDefault();
                    const nextButton = group.querySelectorAll('[role="radio"]')[next];
                    nextButton.focus();
                    nextButton.click();
                });
                group.appendChild(button);
            }

            field.classList.add(field.classList.contains("field")
                ? "setting-field"
                : "setting-control-row");
            select.dataset.switchControl = "1";
            select.hidden = true;
            select.after(group);
            select.addEventListener("change", () => updateSettingSwitch(select));
            updateSettingSwitch(select);
        }
    }

    async function refresh() {
        setStatus(t("env.status.loading", "Loading..."));
        try {
            const response = await fetch("/env/list", { method: "GET", cache: "no-store" });
            if (!response.ok) {
                setStatus(t("env.status.http", "HTTP error:") + " " + response.status);
                return;
            }
            const text = await response.text();
            const envMap = parseEnvList(text);
            hasMtdCustomLayout = Object.prototype.hasOwnProperty.call(envMap, MTD_CUSTOM_ENV) &&
                (envMap[MTD_CUSTOM_ENV] || "").trim() !== "";
            applyCurrentValues(envMap);
            await populateGlbtnButtons();
            await populateMtdLayouts();
            lastEnvSnapshot = snapshotCurrentValues();
            syncMtdCustomVisibility();
            setStatus(t("env.status.ready", "Ready."));
        } catch (error) {
            setStatus(t("env.status.error", "Error:") + " " +
                (error && error.message ? error.message : String(error)));
        }
    }

    async function postEnvUnset(name) {
        const fd = new FormData();
        fd.append("name", name);
        const response = await fetch("/env/unset", { method: "POST", body: fd });
        const body = await response.text();
        if (!response.ok)
            throw new Error(name + ": " + (body || response.status));
    }

    async function postEnvSet(name, value) {
        const fd = new FormData();
        fd.append("name", name);
        fd.append("value", value);
        const response = await fetch("/env/set", { method: "POST", body: fd });
        const body = await response.text();
        if (!response.ok)
            throw new Error(name + ": " + (body || response.status));
    }

    async function saveSetting(name, value, previousValue) {
        if (value === previousValue) return false;
        if (name === GLBTN_KEY_ENV && value === "")
            await postEnvSet(name, GLBTN_DISABLED_VALUE);
        else if (value === "")
            await postEnvUnset(name);
        else
            await postEnvSet(name, value);
        return true;
    }

    async function save() {
        const current = snapshotCurrentValues();
        const previous = lastEnvSnapshot || {};
        const keys = Object.keys(current);

        setStatus(t("env.status.saving", "Saving..."));

        let changed = 0;
        let firstError = null;

        for (const key of keys) {
            try {
                if (await saveSetting(key, current[key], previous[key] || ""))
                    changed++;
            } catch (error) {
                if (!firstError) firstError = error;
            }
        }

        if (firstError) {
            setStatus(t("env.status.error", "Error:") + " " +
                (firstError.message ? firstError.message : String(firstError)));
            return;
        }

        if (!changed) {
            setStatus(t("settings.status.nochange", "No changes."));
            return;
        }

        setStatus(t("env.status.saved", "Saved."));
        await refresh();
    }

    function init() {
        buildAccentControls();
        bindDarkVariantControl();
        buildSettingSwitches();
        bindNetworkSync();
        bindMtdLayoutChange();
        refresh();
    }

    /* publish */
    window.settingsInit = init;
    window.settingsRefresh = refresh;
    window.settingsSave = save;
})();
