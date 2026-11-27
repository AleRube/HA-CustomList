"""Test del servizio custom_list.create_list."""

from unittest.mock import AsyncMock, patch

import pytest
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.custom_list.const import DOMAIN


@pytest.fixture
async def setup_integration(hass: HomeAssistant):
    """Configura Custom List senza servire davvero i file al frontend."""
    entry = MockConfigEntry(domain=DOMAIN, title="Custom List")
    entry.add_to_hass(hass)
    hass.http = AsyncMock()
    hass.config.components.update({"http", "frontend"})
    with patch("custom_components.custom_list.add_extra_js_url") as add_js:
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    assert add_js.called
    assert hass.http.async_register_static_paths.called
    return entry


async def test_utente_normale_crea_lista_condivisa(hass: HomeAssistant, setup_integration, hass_read_only_user) -> None:
    """Un utente non amministratore crea una lista condivisa."""
    assert not hass_read_only_user.is_admin
    result = await hass.services.async_call(
        DOMAIN,
        "create_list",
        {"name": "  Spesa   casa "},
        blocking=True,
        return_response=True,
        context=Context(user_id=hass_read_only_user.id),
    )
    await hass.async_block_till_done()
    assert result["name"] == "Spesa casa"
    assert result["entity_id"] == "todo.spesa_casa"
    state = hass.states.get("todo.spesa_casa")
    assert state is not None
    assert state.attributes["friendly_name"] == "Spesa casa"
    entries = hass.config_entries.async_entries("local_todo")
    assert [e.title for e in entries] == ["Spesa casa"]


async def test_nome_doppio_o_vuoto(hass: HomeAssistant, setup_integration) -> None:
    """Nome già usato o vuoto: errore chiaro, nessuna lista in più."""
    await hass.services.async_call(DOMAIN, "create_list", {"name": "Regali"}, blocking=True, return_response=True)
    await hass.async_block_till_done()
    with pytest.raises(ServiceValidationError, match="Esiste già"):
        await hass.services.async_call(DOMAIN, "create_list", {"name": "regali"}, blocking=True, return_response=True)
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "create_list", {"name": "   "}, blocking=True, return_response=True)
    assert len(hass.config_entries.async_entries("local_todo")) == 1


async def test_config_flow_istanza_unica(hass: HomeAssistant) -> None:
    """Il config flow crea una sola istanza."""
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "form"
    with patch("custom_components.custom_list.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "abort"
    assert result["reason"] == "single_instance_allowed"


async def test_unload(hass: HomeAssistant, setup_integration) -> None:
    """Lo scaricamento toglie il servizio."""
    with patch("custom_components.custom_list.remove_extra_js_url"):
        assert await hass.config_entries.async_unload(setup_integration.entry_id)
    assert not hass.services.has_service(DOMAIN, "create_list")
