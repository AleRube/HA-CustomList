"""Custom List: card per liste condivise e private.

Serve la card al frontend e offre il servizio custom_list.create_list,
che crea una lista condivisa (Lista delle cose da fare locale) anche
per gli utenti che non sono amministratori.
"""

from __future__ import annotations

import asyncio
import logging
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import SOURCE_USER, ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import entity_registry as er

from .const import CARD_FILE, DOMAIN, MAX_NAME_LENGTH, SERVICE_CREATE_LIST, URL_BASE, VERSION

_LOGGER = logging.getLogger(__name__)

_STATIC_KEY = f"{DOMAIN}_static_registered"
_CARD_URL = f"{URL_BASE}/{CARD_FILE}?v={VERSION}"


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
        name = " ".join(str(call.data.get("name", "")).split())
        if not name or len(name) > MAX_NAME_LENGTH:
            raise ServiceValidationError(
                f"Il nome della lista deve avere da 1 a {MAX_NAME_LENGTH} caratteri"
            )

        result = await hass.config_entries.flow.async_init(
            "local_todo", context={"source": SOURCE_USER}
        )
        if result["type"] == FlowResultType.FORM:
            result = await hass.config_entries.flow.async_configure(
                result["flow_id"], {"todo_list_name": name}
            )
        if result["type"] == FlowResultType.ABORT:
            if result.get("reason") == "already_configured":
                raise ServiceValidationError(f"Esiste già una lista chiamata «{name}»")
            raise HomeAssistantError(f"Creazione della lista annullata: {result.get('reason')}")
        if result["type"] != FlowResultType.CREATE_ENTRY:
            if result.get("flow_id"):
                hass.config_entries.flow.async_abort(result["flow_id"])
            raise HomeAssistantError("Creazione della lista non completata")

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

        _LOGGER.info("Lista condivisa «%s» creata (%s)", name, entity_id or "entità in arrivo")
        return {"name": name, "entity_id": entity_id}

    hass.services.async_register(
        DOMAIN,
        SERVICE_CREATE_LIST,
        create_list,
        supports_response=SupportsResponse.OPTIONAL,
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Toglie il servizio e la card."""
    hass.services.async_remove(DOMAIN, SERVICE_CREATE_LIST)
    try:
        remove_extra_js_url(hass, _CARD_URL)
    except KeyError:
        pass
    return True
