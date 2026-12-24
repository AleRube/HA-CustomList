"""Test dei servizi di Custom List."""

from unittest.mock import AsyncMock, patch

import pytest
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import ServiceValidationError, Unauthorized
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
    """Lo scaricamento toglie i servizi."""
    with patch("custom_components.custom_list.remove_extra_js_url"):
        assert await hass.config_entries.async_unload(setup_integration.entry_id)
    assert not hass.services.async_services().get(DOMAIN)


async def _call(hass: HomeAssistant, service: str, data: dict, user=None) -> dict:
    result = await hass.services.async_call(
        DOMAIN, service, data, blocking=True, return_response=True,
        context=Context(user_id=user.id) if user else None,
    )
    await hass.async_block_till_done()
    return result


async def _items(hass: HomeAssistant, entity_id: str) -> list:
    result = await hass.services.async_call(
        "todo", "get_items", {"entity_id": entity_id}, blocking=True, return_response=True
    )
    # il file .ics non conserva i decimi di secondo dell'ora di spunta
    return [
        {k: v.split(".")[0].split("+")[0] if k == "completed" else v for k, v in item.items()}
        for item in result[entity_id]["items"]
    ]


@pytest.fixture
def config_dir(hass: HomeAssistant, tmp_path):
    """Cartella di configurazione vera, per i file delle liste."""
    (tmp_path / ".storage").mkdir()
    hass.config.config_dir = str(tmp_path)


async def test_rinomina(hass: HomeAssistant, config_dir, setup_integration) -> None:
    """Il nome cambia, l'id no; il vecchio nome torna libero."""
    await _call(hass, "create_list", {"name": "Spesa"})
    await _call(hass, "create_list", {"name": "Regali"})
    await _call(hass, "rename_list", {"entity_id": "todo.spesa", "name": "Spesa casa"})
    assert hass.states.get("todo.spesa").name == "Spesa casa"
    with pytest.raises(ServiceValidationError, match="Esiste già"):
        await _call(hass, "rename_list", {"entity_id": "todo.spesa", "name": "regali"})
    result = await _call(hass, "create_list", {"name": "Spesa"})
    assert result["entity_id"] != "todo.spesa"
    assert hass.states.get(result["entity_id"]).name == "Spesa"


async def test_elimina_e_ripristina(hass: HomeAssistant, config_dir, setup_integration) -> None:
    """Il ripristino rimette voci, spunte, descrizioni, nome e id."""
    await _call(hass, "create_list", {"name": "Spesa"})
    for item in ("Pane", "Caffè"):
        await hass.services.async_call(
            "todo", "add_item", {"entity_id": "todo.spesa", "item": item, "description": "[cat:Altro][qty:2]"}, blocking=True
        )
    await hass.services.async_call(
        "todo", "update_item", {"entity_id": "todo.spesa", "item": "Pane", "status": "completed"}, blocking=True
    )
    await _call(hass, "rename_list", {"entity_id": "todo.spesa", "name": "Spesa casa"})
    before = await _items(hass, "todo.spesa")
    assert len(before) == 2

    gone = await _call(hass, "delete_list", {"entity_id": "todo.spesa"})
    assert hass.states.get("todo.spesa") is None
    assert not hass.config_entries.async_entries("local_todo")

    # nel frattempo un'altra lista prende il vecchio nome e il vecchio id
    other = await _call(hass, "create_list", {"name": "Spesa"})
    assert await _items(hass, other["entity_id"]) == []
    await _call(hass, "delete_list", {"entity_id": other["entity_id"]})

    back = await _call(hass, "restore_list", {"restore_id": gone["restore_id"]})
    assert back["entity_id"] == "todo.spesa"
    assert hass.states.get("todo.spesa").name == "Spesa casa"
    assert await _items(hass, "todo.spesa") == before
    with pytest.raises(ServiceValidationError, match="ripristinare"):
        await _call(hass, "restore_list", {"restore_id": gone["restore_id"]})


async def test_ripristina_con_id_occupato(hass: HomeAssistant, config_dir, setup_integration) -> None:
    """Se id e file sono occupati la lista torna lo stesso, senza toccare l'altra."""
    await _call(hass, "create_list", {"name": "Spesa"})
    await hass.services.async_call("todo", "add_item", {"entity_id": "todo.spesa", "item": "Pane"}, blocking=True)
    gone = await _call(hass, "delete_list", {"entity_id": "todo.spesa"})
    await _call(hass, "create_list", {"name": "Spesa"})
    with pytest.raises(ServiceValidationError, match="Esiste già"):
        await _call(hass, "restore_list", {"restore_id": gone["restore_id"]})
    await _call(hass, "rename_list", {"entity_id": "todo.spesa", "name": "Nuova"})
    back = await _call(hass, "restore_list", {"restore_id": gone["restore_id"]})
    assert [i["summary"] for i in await _items(hass, back["entity_id"])] == ["Pane"]
    assert hass.states.get(back["entity_id"]).name == "Spesa"
    assert await _items(hass, "todo.spesa") == []


async def test_permessi(hass: HomeAssistant, config_dir, setup_integration, hass_read_only_user) -> None:
    """Chi ha sola lettura non rinomina né elimina."""
    await _call(hass, "create_list", {"name": "Spesa"})
    for service in ("rename_list", "delete_list"):
        with pytest.raises(Unauthorized):
            await _call(hass, service, {"entity_id": "todo.spesa", "name": "X"}, hass_read_only_user)
    assert hass.states.get("todo.spesa").name == "Spesa"
    with pytest.raises(ServiceValidationError):
        await _call(hass, "delete_list", {"entity_id": "todo.inesistente"})
