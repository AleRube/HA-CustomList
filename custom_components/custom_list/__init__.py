"""Custom List: card per liste condivise e private.

Serve la card al frontend e offre i servizi per creare, rinominare, eliminare
e ripristinare le liste condivise (Lista delle cose da fare locale) anche per
gli utenti che non sono amministratori.
"""

from __future__ import annotations

import asyncio
import logging
from pathlib import Path

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import SOURCE_USER, ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError, Unauthorized
from homeassistant.helpers import entity_registry as er
from homeassistant.util import slugify
from homeassistant.util.ulid import ulid_now

from .const import (
    CARD_FILE,
    DOMAIN,
    MAX_BACKUPS,
    MAX_NAME_LENGTH,
    SERVICE_CREATE_LIST,
    SERVICE_DELETE_LIST,
    SERVICE_RENAME_LIST,
    SERVICE_RESTORE_LIST,
    SERVICES,
    URL_BASE,
    VERSION,
)

_LOGGER = logging.getLogger(__name__)

_STATIC_KEY = f"{DOMAIN}_static_registered"
_CARD_URL = f"{URL_BASE}/{CARD_FILE}?v={VERSION}"


LOCAL_TODO = "local_todo"
_BACKUPS_KEY = f"{DOMAIN}_backups"


def _clean_name(value: object) -> str:
    name = " ".join(str(value or "").split())
    if not name or len(name) > MAX_NAME_LENGTH:
        raise ServiceValidationError(
            f"Il nome della lista deve avere da 1 a {MAX_NAME_LENGTH} caratteri"
        )
    return name


def _ics_path(hass: HomeAssistant, key: str) -> Path:
    """File in cui Lista delle cose da fare locale salva le voci."""
    return Path(hass.config.path(".storage", f"local_todo.{key}.ics"))


def _check_name_free(hass: HomeAssistant, name: str, skip: str | None = None) -> None:
    """Errore se un'altra lista si chiama già così."""
    wanted = slugify(name)
    for state in hass.states.async_all("todo"):
        if state.entity_id != skip and slugify(state.name) == wanted:
            raise ServiceValidationError(f"Esiste già una lista chiamata «{state.name}»")


async def _get_list(hass: HomeAssistant, call: ServiceCall) -> er.RegistryEntry:
    """Lista indicata nella chiamata, se l'utente la può modificare."""
    entity_id = str(call.data.get("entity_id", ""))
    if call.context.user_id:
        user = await hass.auth.async_get_user(call.context.user_id)
        if user is None or not user.permissions.check_entity(entity_id, POLICY_CONTROL):
            raise Unauthorized(
                context=call.context, entity_id=entity_id, permission=POLICY_CONTROL
            )
    reg_entry = er.async_get(hass).async_get(entity_id)
    if reg_entry is None or reg_entry.domain != "todo":
        raise ServiceValidationError("Questa lista non si può modificare dalla card")
    return reg_entry


async def _create(hass: HomeAssistant, name: str, ics: bytes | None = None) -> str | None:
    """Crea una lista locale, eventualmente con le voci già dentro."""
    # il file prende il nome della lista: se è ancora di una lista rinominata, se ne usa un altro
    used = {e.data.get("storage_key") for e in hass.config_entries.async_entries(LOCAL_TODO)}
    base, num = name, 1
    while slugify(base) in used:
        num += 1
        base = f"{name} {num}"

    path = _ics_path(hass, slugify(base))
    if ics is not None:
        await hass.async_add_executor_job(path.write_bytes, ics)

    result = await hass.config_entries.flow.async_init(LOCAL_TODO, context={"source": SOURCE_USER})
    if result["type"] == FlowResultType.FORM:
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"todo_list_name": base}
        )
    if result["type"] != FlowResultType.CREATE_ENTRY:
        if result.get("flow_id") and result["type"] != FlowResultType.ABORT:
            hass.config_entries.flow.async_abort(result["flow_id"])
        if ics is not None:
            await hass.async_add_executor_job(lambda: path.unlink(missing_ok=True))
        raise HomeAssistantError(
            f"Creazione della lista non completata: {result.get('reason') or 'errore'}"
        )

    new_entry = result["result"]
    registry = er.async_get(hass)
    entity_id = None
    for _ in range(50):
        entity_id = next(
            (
                e.entity_id
                for e in er.async_entries_for_config_entry(registry, new_entry.entry_id)
                if e.domain == "todo"
            ),
            None,
        )
        if entity_id:
            break
        await asyncio.sleep(0.1)

    if base != name:
        hass.config_entries.async_update_entry(new_entry, title=name)
        if entity_id:
            registry.async_update_entity(entity_id, name=name)
    return entity_id


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Registra la card e il servizio di creazione liste."""
    if not hass.data.get(_STATIC_KEY):
        # i percorsi statici non si possono togliere: si registrano una sola volta
        await hass.http.async_register_static_paths(
            [StaticPathConfig(URL_BASE, str(Path(__file__).parent / "www"), True)]
        )
        hass.data[_STATIC_KEY] = True
    add_extra_js_url(hass, _CARD_URL)

    async def create_list(call: ServiceCall) -> dict:
        name = _clean_name(call.data.get("name"))
        _check_name_free(hass, name)
        entity_id = await _create(hass, name)
        _LOGGER.info("Lista condivisa «%s» creata (%s)", name, entity_id or "entità in arrivo")
        return {"name": name, "entity_id": entity_id}

    async def rename_list(call: ServiceCall) -> dict:
        reg_entry = await _get_list(hass, call)
        name = _clean_name(call.data.get("name"))
        _check_name_free(hass, name, skip=reg_entry.entity_id)
        # l'id dell'entità non cambia: automazioni e dashboard continuano a funzionare
        er.async_get(hass).async_update_entity(reg_entry.entity_id, name=name)
        entry = hass.config_entries.async_get_entry(reg_entry.config_entry_id or "")
        if entry and entry.domain == LOCAL_TODO:
            hass.config_entries.async_update_entry(entry, title=name)
        return {"name": name, "entity_id": reg_entry.entity_id}

    async def delete_list(call: ServiceCall) -> dict:
        reg_entry = await _get_list(hass, call)
        entry = hass.config_entries.async_get_entry(reg_entry.config_entry_id or "")
        if entry is None or entry.domain != LOCAL_TODO:
            raise ServiceValidationError(
                "Questa lista appartiene a un'altra integrazione: si elimina da lì"
            )
        state = hass.states.get(reg_entry.entity_id)
        name = state.name if state else reg_entry.name or entry.title
        path = _ics_path(hass, entry.data["storage_key"])

        def read() -> bytes:
            return path.read_bytes() if path.exists() else b""

        backup = {
            "name": name,
            "list_name": entry.data["todo_list_name"],
            "ics": await hass.async_add_executor_job(read),
            "entity_id": reg_entry.entity_id,
            "icon": reg_entry.icon,
            "area_id": reg_entry.area_id,
            "labels": reg_entry.labels,
            "aliases": reg_entry.aliases,
        }
        await hass.config_entries.async_remove(entry.entry_id)

        restore_id = ulid_now()
        backups = hass.data.setdefault(_BACKUPS_KEY, {})
        backups[restore_id] = backup
        while len(backups) > MAX_BACKUPS:
            backups.pop(next(iter(backups)))
        _LOGGER.info("Lista condivisa «%s» eliminata", name)
        return {"name": name, "entity_id": reg_entry.entity_id, "restore_id": restore_id}

    async def restore_list(call: ServiceCall) -> dict:
        backups = hass.data.get(_BACKUPS_KEY, {})
        restore_id = str(call.data.get("restore_id", ""))
        backup = backups.get(restore_id)
        if backup is None:
            raise ServiceValidationError("Questa lista non si può più ripristinare")
        name = backup["name"]
        _check_name_free(hass, name)
        entity_id = await _create(hass, backup["list_name"], backup["ics"])
        backups.pop(restore_id, None)
        if entity_id:
            registry = er.async_get(hass)
            changes = {k: backup[k] for k in ("icon", "area_id", "labels", "aliases")}
            old_id = backup["entity_id"]
            if old_id != entity_id and not registry.async_get(old_id) and not hass.states.get(old_id):
                changes["new_entity_id"] = old_id
            registry_entry = registry.async_update_entity(entity_id, name=name, **changes)
            entity_id = registry_entry.entity_id
            entry = hass.config_entries.async_get_entry(registry_entry.config_entry_id or "")
            if entry:
                hass.config_entries.async_update_entry(entry, title=name)
        _LOGGER.info("Lista condivisa «%s» ripristinata (%s)", name, entity_id)
        return {"name": name, "entity_id": entity_id}

    for service, handler in (
        (SERVICE_CREATE_LIST, create_list),
        (SERVICE_RENAME_LIST, rename_list),
        (SERVICE_DELETE_LIST, delete_list),
        (SERVICE_RESTORE_LIST, restore_list),
    ):
        hass.services.async_register(
            DOMAIN, service, handler, supports_response=SupportsResponse.OPTIONAL
        )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Toglie i servizi e la card."""
    for service in SERVICES:
        hass.services.async_remove(DOMAIN, service)
    try:
        remove_extra_js_url(hass, _CARD_URL)
    except KeyError:
        pass
    return True
