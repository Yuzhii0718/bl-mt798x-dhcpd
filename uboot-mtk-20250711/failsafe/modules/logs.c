/* SPDX-License-Identifier: GPL-2.0 */
/*
 * Copyright (C) 2026 Yuzhii0718
 *
 * All rights reserved.
 *
 * This file is part of the project uboot-airoha-mediatek.
 * You may not use, copy, modify or distribute this file except in compliance with the license agreement.
 *
 * Bounded, volatile event log for the failsafe UI.
 */

#include <malloc.h>
#include <linux/errno.h>
#include <time.h>
#include <vsprintf.h>
#include <linux/kernel.h>
#include <linux/string.h>
#include <net/mtk_httpd.h>

#include <failsafe/internal.h>
#include <failsafe/helpers.h>

#define FAILSAFE_LOG_CAPACITY		64
#define FAILSAFE_LOG_MESSAGE_SIZE	160
#define FAILSAFE_LOG_MODULE_SIZE	16
#define FAILSAFE_LOG_EVENT_SIZE		24
#define FAILSAFE_LOG_API_LIMIT		24
#define FAILSAFE_LOG_JSON_SIZE		(40 * 1024)

struct failsafe_log_entry {
	u32 sequence;
	u32 uptime_ms;
	enum failsafe_log_level level;
	char component[FAILSAFE_LOG_MODULE_SIZE];
	char event[FAILSAFE_LOG_EVENT_SIZE];
	char message[FAILSAFE_LOG_MESSAGE_SIZE];
};

static struct failsafe_log_entry failsafe_logs[FAILSAFE_LOG_CAPACITY];
static u32 failsafe_log_next;
static u32 failsafe_log_count;
static u32 failsafe_log_sequence = 1;

static const char *failsafe_log_level_name(enum failsafe_log_level level)
{
	switch (level) {
	case FAILSAFE_LOG_DEBUG:
		return "debug";
	case FAILSAFE_LOG_WARN:
		return "warn";
	case FAILSAFE_LOG_ERROR:
		return "error";
	case FAILSAFE_LOG_SUCCESS:
		return "success";
	case FAILSAFE_LOG_INFO:
	default:
		return "info";
	}
}

void failsafe_log(enum failsafe_log_level level, const char *component,
		  const char *event, const char *fmt, ...)
{
	struct failsafe_log_entry *entry = &failsafe_logs[failsafe_log_next];
	va_list args;

	entry->sequence = failsafe_log_sequence++;
	entry->uptime_ms = get_timer(0);
	entry->level = level;
	strlcpy(entry->component, component ? component : "failsafe",
		sizeof(entry->component));
	strlcpy(entry->event, event ? event : "event", sizeof(entry->event));

	va_start(args, fmt);
	vsnprintf(entry->message, sizeof(entry->message), fmt, args);
	va_end(args);

	failsafe_log_next = (failsafe_log_next + 1) % FAILSAFE_LOG_CAPACITY;
	if (failsafe_log_count < FAILSAFE_LOG_CAPACITY)
		failsafe_log_count++;
}

static int failsafe_log_parse_u32(struct httpd_request *request,
				  const char *key, u32 default_value,
				  u32 *value)
{
	struct httpd_form_value *form;
	u32 parsed = 0;
	size_t i;

	form = httpd_request_find_value(request, key);
	if (!form) {
		*value = default_value;
		return 0;
	}
	if (!form->data || !form->size)
		return -EINVAL;

	for (i = 0; i < form->size; i++) {
		u32 digit;

		if (form->data[i] < '0' || form->data[i] > '9')
			return -EINVAL;
		digit = form->data[i] - '0';
		if (parsed > (~0U - digit) / 10)
			return -ERANGE;
		parsed = parsed * 10 + digit;
	}

	*value = parsed;
	return 0;
}

static void failsafe_logs_handler(enum httpd_uri_handler_status status,
				  struct httpd_request *request,
				  struct httpd_response *response)
{
	struct failsafe_log_entry *entry;
	char *buf;
	char esc_component[FAILSAFE_LOG_MODULE_SIZE * 6 + 1];
	char esc_event[FAILSAFE_LOG_EVENT_SIZE * 6 + 1];
	char esc_message[FAILSAFE_LOG_MESSAGE_SIZE * 6 + 1];
	u32 after, before, limit, oldest, first, available, count, latest;
	bool truncated = false;
	bool has_older = false;
	int len, i, ret;

	if (status == HTTP_CB_CLOSED) {
		failsafe_free_session(status, response);
		return;
	}
	if (status != HTTP_CB_NEW)
		return;

	if (!request || request->method != HTTP_POST) {
		failsafe_http_reply_json(response, 405, "{\"error\":\"method\"}");
		return;
	}

	ret = failsafe_log_parse_u32(request, "after", 0, &after);
	if (ret) {
		failsafe_http_reply_json(response, 400,
					 "{\"error\":\"invalid after\"}");
		return;
	}
	ret = failsafe_log_parse_u32(request, "before", 0, &before);
	if (ret || (after && before)) {
		failsafe_http_reply_json(response, 400,
					 "{\"error\":\"invalid cursor\"}");
		return;
	}
	ret = failsafe_log_parse_u32(request, "limit",
				     FAILSAFE_LOG_API_LIMIT, &limit);
	if (ret || !limit) {
		failsafe_http_reply_json(response, 400,
					 "{\"error\":\"invalid limit\"}");
		return;
	}
	limit = min(limit, (u32)FAILSAFE_LOG_API_LIMIT);

	buf = malloc(FAILSAFE_LOG_JSON_SIZE);
	if (!buf) {
		failsafe_http_reply_json(response, 500, "{\"error\":\"oom\"}");
		return;
	}

	oldest = (failsafe_log_next + FAILSAFE_LOG_CAPACITY -
		  failsafe_log_count) % FAILSAFE_LOG_CAPACITY;
	first = oldest;
	available = failsafe_log_count;
	latest = failsafe_log_sequence - 1;

	if (before) {
		u32 older_count = 0;

		if (failsafe_log_count &&
		    before < failsafe_logs[oldest].sequence)
			truncated = true;
		while (older_count < available &&
		       failsafe_logs[(oldest + older_count) %
				     FAILSAFE_LOG_CAPACITY].sequence < before)
			older_count++;
		first = (oldest + older_count - min(older_count, limit)) %
			FAILSAFE_LOG_CAPACITY;
		available = min(older_count, limit);
		has_older = older_count > limit;
	} else if (!after && available > limit) {
		first = (failsafe_log_next + FAILSAFE_LOG_CAPACITY - limit) %
			FAILSAFE_LOG_CAPACITY;
		available = limit;
		has_older = true;
	} else if (after && failsafe_log_count) {
		u32 oldest_sequence = failsafe_logs[oldest].sequence;

		if (after < oldest_sequence - 1)
			truncated = true;
		while (available &&
		       failsafe_logs[first].sequence <= after) {
			first = (first + 1) % FAILSAFE_LOG_CAPACITY;
			available--;
		}
		if (available > limit) {
			available = limit;
			has_older = truncated;
		}
	}

	count = available;
	len = buf_appendf(buf, FAILSAFE_LOG_JSON_SIZE, 0,
			  "{\"entries\":[");
	for (i = 0; i < count; i++) {
		entry = &failsafe_logs[(first + i) % FAILSAFE_LOG_CAPACITY];
		json_escape(esc_component, sizeof(esc_component),
			    entry->component);
		json_escape(esc_event, sizeof(esc_event), entry->event);
		json_escape(esc_message, sizeof(esc_message), entry->message);

		len = buf_appendf(buf, FAILSAFE_LOG_JSON_SIZE, len,
				  "%s{\"seq\":%u,\"uptime_ms\":%u,"
				  "\"level\":\"%s\",\"component\":\"%s\","
				  "\"event\":\"%s\",\"message\":\"%s\"}",
				  i ? "," : "", entry->sequence,
				  entry->uptime_ms,
				  failsafe_log_level_name(entry->level),
				  esc_component, esc_event, esc_message);
	}
	buf_appendf(buf, FAILSAFE_LOG_JSON_SIZE, len,
		    "],\"latest\":%u,\"truncated\":%s,"
		    "\"has_older\":%s}",
		    latest, truncated ? "true" : "false",
		    has_older ? "true" : "false");

	failsafe_http_reply_json_alloc(response, 200, buf, buf);
}

static void failsafe_logs_clear_handler(enum httpd_uri_handler_status status,
					struct httpd_request *request,
					struct httpd_response *response)
{
	if (status == HTTP_CB_CLOSED) {
		failsafe_free_session(status, response);
		return;
	}
	if (status != HTTP_CB_NEW)
		return;

	if (!request || request->method != HTTP_POST) {
		failsafe_http_reply_json(response, 405,
					 "{\"error\":\"method\"}");
		return;
	}

	failsafe_log_next = 0;
	failsafe_log_count = 0;
	failsafe_http_reply_json(response, 200, "{\"ok\":true}");
}

void failsafe_log_register_handlers(struct httpd_instance *inst)
{
	httpd_register_uri_handler(inst, "/logs/poll",
				   &failsafe_logs_handler, NULL);
	httpd_register_uri_handler(inst, "/logs/clear",
				   &failsafe_logs_clear_handler, NULL);
}
