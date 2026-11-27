"""Configurazione di Custom List dall'interfaccia."""

from __future__ import annotations

from homeassistant.config_entries import ConfigFlow

from .const import DOMAIN


class CustomListConfigFlow(ConfigFlow, domain=DOMAIN):
    """Un solo passo di conferma: l'integrazione non ha opzioni."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is None:
            return self.async_show_form(step_id="user")
        return self.async_create_entry(title="Custom List", data={})
