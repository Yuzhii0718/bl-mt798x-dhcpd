# Migrating a device from an NMBM build to a raw-NAND build (stale `mtdids`)

## Symptom

After switching the bootloader from an **NMBM** build to a **raw-NAND** build
(e.g. `configs/` → `configs-fit/`, or enabling `_NAND_SKIP_BAD` / disabling
`CONFIG_ENABLE_NAND_NMBM`), the boot log shows:

```
Loading Environment from MTD... OK
...
Saving Environment to MTD... Could not find a valid device for nmbm0
*** Warning - get_mtd_device_nm() failed, using default environment
Failed (-19)
```

and the device cannot persist the environment any more:

```
MT7981> saveenv
Saving Environment to MTD... Could not find a valid device for nmbm0
Failed (-19)
```

## Root cause

The environment stored in `u-boot-env` still contains the layout of the
*previous* build, typically:

```
mtdids=nmbm0=nmbm0
mtdparts=nmbm0:1024k(bl2),512k(u-boot-env),2048k(Factory),256k(bdinfo),2048k(fip),122880k(ubi)
```

`env/mtd.c:setup_mtd_device()` calls `mtd_probe_devices()`, which applies the
`mtdids`/`mtdparts` **from the environment**, not the compiled
`CONFIG_MTDIDS_DEFAULT`/`CONFIG_MTDPARTS_DEFAULT`. The new build has no `nmbm0`
device, so no partitions are created, `get_mtd_device_nm(CONFIG_ENV_MTD_DEV)`
fails and the whole environment is replaced by the built-in default **for this
session only** — the stored environment in flash is left untouched.

Consequences:

1. `saveenv` never succeeds (no MTD device to write to).
2. Any environment change is lost on the next boot.
3. `failsafe=1` cannot be cleared by the bootloader, so the device re-enters
   the web failsafe at every boot — an effective boot loop, even though
   `reset`/reboot itself works.

## Fix on a running device

From the U-Boot console (reachable through UART, or exit the web failsafe with
`Ctrl+C`):

```
setenv mtdids spi-nand0=spi-nand0
setenv mtdparts spi-nand0:1024k(bl2),512k(u-boot-env),2048k(Factory),256k(bdinfo),2048k(fip),-(ubi)
saveenv
reset
```

`saveenv` now succeeds because the `mtdids` in RAM point at an existing device.
The compiled defaults then take over and the stored environment is repaired.

From a running OpenWrt (raw NAND view), the same can be done with
`fw_setenv mtdids ...`, `fw_setenv mtdparts ...`, or by erasing the
environment partition (invalid CRC → compiled default environment).

## Code fix (implemented)

The fallback is now self-healing: when the device named by the stored layout is
missing, `env/mtd.c` repairs `mtdids`/`mtdparts` in RAM from the compiled
defaults, re-probes and retries instead of silently dropping to the default
environment. Because `setup_mtd_device()` runs before `env_export()` in
`env_mtd_save()`, the repaired values are written by the same `saveenv` call.

In `env/mtd.c:setup_mtd_device()`:

```c
mtd_probe_devices();

mtd = get_mtd_device_nm(CONFIG_ENV_MTD_DEV);
if (IS_ERR_OR_NULL(mtd) && env_get("mtdids")) {
	const char *ids = env_get("mtdids");
	const char *parts = env_get("mtdparts");

	/*
	 * The stored layout refers to a device that this build does not
	 * provide (e.g. nmbm0 after switching to raw NAND). Replace it with
	 * the compiled defaults so that the environment stays writable.
	 */
	env_set("mtdids", CONFIG_MTDIDS_DEFAULT);
	env_set("mtdparts", CONFIG_MTDPARTS_DEFAULT);
	printf("env: replacing layout '%s' with '%s'\n", ids,
	       CONFIG_MTDIDS_DEFAULT);
	(void)parts;

	mtd_probe_devices();
	mtd = get_mtd_device_nm(CONFIG_ENV_MTD_DEV);
}
```

Note: this only triggers when the compiled default device actually exists, so
boards with a genuinely broken configuration still fail loudly.

## Prevention

When changing NAND mode (`NMBM ↔ raw`, `_NAND_SKIP_BAD`, fixed mtdparts, etc.),
clear the stored layout variables in the **same** step that flashes the new
bootloader, or keep the old device name available during the first boot.
