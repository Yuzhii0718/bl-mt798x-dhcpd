/* SPDX-License-Identifier: GPL-2.0 */
/*
 * Copyright (C) 2026 Yuzhii0718
 *
 * Shared helpers for the failsafe console front ends (web console and
 * telnetd): platform-aware default prompt and network-command detection.
 */

#ifndef _FAILSAFE_CONSOLE_H_
#define _FAILSAFE_CONSOLE_H_

#include <env.h>
#include <linux/kernel.h>
#include <linux/string.h>
#include <linux/types.h>

/*
 * Default prompt when neither the "prompt" environment variable nor
 * CONFIG_SYS_PROMPT supplies one.  This tree builds four vendor platforms
 * (see build.sh: airoha / econet / mediatek / mtmips), so the fallback
 * follows the ARCH_* symbol selected by the defconfig instead of being
 * hardcoded to the MediaTek name.
 */
static inline const char *failsafe_arch_prompt(void)
{
#if defined(CONFIG_ARCH_AIROHA)
	return "AIROHA> ";
#elif defined(CONFIG_ARCH_MEDIATEK)
	return "MTK> ";
#elif defined(CONFIG_ARCH_MTMIPS)
	return "MTMIPS> ";
#elif defined(CONFIG_ARCH_ECONET)
	return "ECONET> ";
#else
	return "U-BOOT> ";
#endif
}

static inline const char *failsafe_console_prompt(void)
{
	const char *p = env_get("prompt");

	if (p && p[0])
		return p;

#ifdef CONFIG_SYS_PROMPT
	return CONFIG_SYS_PROMPT;
#else
	return failsafe_arch_prompt();
#endif
}

/*
 * Commands that leave Ethernet halted on net_loop() exit.  Detection is a
 * substring match, as before: "tftpboot" and "dhcp; ..." are both covered.
 */
static inline bool failsafe_cmd_is_network(const char *cmd)
{
	static const char *const keywords[] = {
		"tftp", "ping", "dhcp", "bootp",
		"nfs", "rarp", "wget", "tcp",
	};
	unsigned int i;

	if (!cmd)
		return false;

	for (i = 0; i < ARRAY_SIZE(keywords); i++)
		if (strstr(cmd, keywords[i]))
			return true;

	return false;
}

#endif /* _FAILSAFE_CONSOLE_H_ */
