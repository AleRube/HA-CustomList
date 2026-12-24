# Custom List

<img src="custom_components/custom_list/brand/icon.png" alt="" width="96">

Card per Home Assistant per liste di ogni tipo (spesa, invitati, materiali, film…), costruita sulle entità **To-do** di Home Assistant.

<img src="docs/screenshot.png" alt="Custom List Card con la lista della spesa" width="380"> <img src="docs/aggiungi.png" alt="Il popup Aggiungi con le voci simili proposte" width="380">

- Tutti i comandi su **una sola riga**: scelta della lista, ordinamento, annulla, comprimi tutto e aggiungi. Il resto dello spazio è per la lista.
- Premi **+**: si apre un popup in cui scrivi la voce, se vuoi la **quantità** con la sua **unità di misura** (Q.tà, g, hg, kg, ml, lt, conf), e confermi con *Aggiungi* (o Invio).
- **Annulla (↶)**: torna indietro di una o più azioni sulla lista (aggiunte, spunte, modifiche, eliminazioni, «Rimuovi spuntati»).
- **Modifica veloce**: tocca la matita accanto alla voce, oppure tienila premuta (tasto destro dal computer), per cambiarne nome, quantità e categoria, o per eliminarla.
- **Niente doppioni**: se la voce c'è già non viene riscritta; se era spuntata le viene tolta la spunta, e se hai scritto una quantità viene aggiornata.
- **Voci simili**: se scrivi «carote» e in lista ci sono «Carote rosse» e «Carote gialle», la card te le propone e scegli tu se riprendere una di quelle o aggiungere solo «Carote».
- **Categorie** assegnate in automatico (frutta e verdura, latticini, dispensa…) oppure scelte a mano.
- **Categorie personalizzabili**: le crei, rinomini, elimini e metti nell'ordine dei reparti del tuo supermercato.
- **Spuntati**: le voci spuntate escono dalla loro categoria e finiscono in una sezione unica, sempre chiusa. Se le togli la spunta o le riaggiungi, tornano nella loro categoria.
- Categorie **comprimibili** una per una o tutte insieme con «Comprimi tutto».
- Ordinamento **per categorie** o **alfabetico (A–Z)**.
- Più liste nella stessa card (Spesa, Invitati, Materiali, Film…): premi il nome della lista per sceglierne un'altra da un popup, con il numero di voci ancora da spuntare.
- **Liste condivise o private**: chi crea una lista sceglie se la vedono e la modificano tutti gli utenti di casa, oppure se la vede solo lui.
- Segue il tema di Home Assistant: chiaro, scuro o il tema che usi tu, anche nei menu a tendina.

<img src="docs/temi.png" alt="La card con il tema chiaro e con il tema scuro di Home Assistant" width="640">

## Requisiti

- Home Assistant 2024.6 o successivo.
- L'integrazione **Lista delle cose da fare locale** (*Local To-do*), già inclusa in Home Assistant: è quella che usa la card per le liste condivise. Non serve configurarla prima: le liste si creano dalla card.

## Installazione

Il repository contiene un'integrazione, **Custom List**, che porta con sé la card. L'integrazione serve a due cose: carica la card in tutte le dashboard (niente risorse da aggiungere a mano) e permette a **tutti gli utenti**, non solo agli amministratori, di creare liste condivise.

### Con HACS

1. HACS → menu ⋮ in alto a destra → **Repository personalizzati**.
2. Repository: `https://github.com/AleRube/HA-CustomList`, tipo **Integrazione**.
3. Cerca **Custom List**, scaricala e **riavvia Home Assistant**.
4. *Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Custom List* (va fatto una volta sola, da un amministratore).
5. Ricarica la pagina del browser e aggiungi la card alla dashboard.

> Se avevi già installato la card da HACS come **Dashboard** (versioni 0.1 e 0.2), rimuovila da HACS e togli la risorsa `ha-custom-list.js` da *Impostazioni → Dashboard → Risorse*: adesso la carica l'integrazione.

### A mano

1. Copia la cartella `custom_components/custom_list` in `config/custom_components/`.
2. Riavvia Home Assistant e aggiungi l'integrazione **Custom List** come al punto 4.

L'icona dell'integrazione compare in *Dispositivi e servizi* e in HACS da Home Assistant 2026.3 in poi.

## Liste condivise e private

Premi il nome della lista in alto: dal popup scegli quale vedere oppure, con **+ Nuova lista**, ne crei una e decidi come farla:

<img src="docs/liste.png" alt="Liste condivise e lista privata con il lucchetto" width="420">

| | Condivisa | Privata |
|---|---|---|
| Chi la vede e la modifica | Tutti gli utenti di Home Assistant | Solo l'utente che l'ha creata |
| Dove viene salvata | Come lista To-do (integrazione *Lista delle cose da fare locale*) | Nel profilo Home Assistant dell'utente |
| Chi può crearla | Qualsiasi utente | Qualsiasi utente |
| Visibile anche nella pagina *Liste* di HA, nell'app e negli assistenti vocali | Sì | No, solo in questa card |

- Le liste private hanno il lucchetto accanto al nome.
- **Rinominare o eliminare**: nel popup delle liste tocca la matita accanto alla lista. Prima di eliminare, la card chiede conferma. L'id dell'entità (`todo.…`) non cambia quando rinomini.
- **Annullare**: dopo un cambio nome o un'eliminazione, nel popup compare il tasto **↶ Annulla**. L'eliminazione annullata rimette la lista con voci, spunte, quantità e categorie. Si torna indietro di più passi, ma solo finché non ricarichi la pagina o chiudi l'app; per le liste condivise, anche finché non riavvii Home Assistant.
- Una lista condivisa viene rinominata o eliminata per tutti; può farlo qualsiasi utente che ha il permesso di modificarla. Si eliminano dalla card solo le liste *Lista delle cose da fare locale*: quelle di altre integrazioni si eliminano da lì.
- Le liste condivise si possono creare anche da automazioni e script con il servizio `custom_list.create_list` (campo `name`). Ci sono anche `rename_list`, `delete_list` e `restore_list`.
- Gli altri utenti non vedono le liste private né nella card né tramite l'interfaccia di Home Assistant. Restano comunque salvate nei file di configurazione sul server, quindi chi ha accesso a quei file (per esempio con l'add-on File editor o Samba) può leggerle.
- Per vedere subito nella card le nuove liste condivise create con **+ Nuova lista**, non impostare `entities` (la card mostra allora tutte le liste To-do).

## Configurazione

```yaml
type: custom:custom-list-card
```

Oppure, per mostrare solo alcune liste condivise:

```yaml
type: custom:custom-list-card
entities:
  - todo.spesa
  - entity: todo.ferramenta
    name: Ferramenta
```

| Opzione | Descrizione |
|---|---|
| `title` | Facoltativo: titolo da mostrare sopra la card. Se manca, la card non ha titolo. |
| `entities` | Le liste condivise da mostrare. Se manca, la card mostra tutte le entità `todo.*` (consigliato). Ogni voce può essere l'id dell'entità o un oggetto con `entity` e `name`. Le liste private dell'utente si vedono sempre. |
| `categories` | Facoltativo: elenco iniziale delle categorie, al posto di quelle predefinite. Dopo la prima modifica dalla card vale l'elenco salvato. |

Esempio con categorie iniziali:

```yaml
type: custom:custom-list-card
entities:
  - todo.spesa
categories:
  - Frutta e verdura
  - Banco frigo
  - Dispensa
  - Detersivi
```

## Come si usa

- **Aggiungere**: premi **+** in alto a destra, scrivi la voce nel popup e conferma. Il popup resta aperto per inserire altre voci di seguito; si chiude con *Chiudi*, ✕, *Esc* o toccando fuori. Con «Categoria: Automatica» la card sceglie la categoria in base al nome; puoi sceglierla tu dal menu.
- **Nuova categoria**: dal menu Categoria del popup scegli *+ Nuova categoria…*, oppure usa il pulsante **Categorie** in fondo alla card.
- **Quantità e unità**: scrivi il numero nel campo accanto alla voce e scegli l'unità (Q.tà, g, hg, kg, ml, lt, conf); se non scrivi niente è 1. Sulla voce le Q.tà si leggono in pezzi, per esempio «6 pz». Compare a destra di ogni voce; toccala per cambiarla. Quando riaggiungi una voce che è già in lista (anche spuntata), la card ti chiede la quantità: scrivila e conferma, tocca «Come prima» per tenere quella di prima, oppure conferma vuoto per quantità 1. Se l'avevi già scritta nel campo «Quantità», non te la chiede.
- **Modificare una voce**: tocca la matita accanto alla voce, oppure tienila premuta (dal computer, tasto destro). Puoi cambiare nome, quantità e categoria, oppure eliminarla (va toccato due volte *Elimina*). *Esc* o *Annulla* chiudono senza salvare.
- **Spostare una voce** in un'altra categoria: tienila premuta e cambia la categoria. La card se lo ricorda: se in futuro riaggiungi la stessa voce, finisce nella stessa categoria.
- **Gestire le categorie** (pulsante *Categorie*): frecce per l'ordine, matita per rinominare, ✕ per eliminare (va toccata due volte; le voci passano in «Altro»). «Altro» resta sempre in fondo.
- **Annullare**: il tasto **↶** in alto annulla l'ultima azione fatta su quella lista; premilo più volte per tornare indietro di più passi (fino a 30). Vale per la sessione aperta: se ricarichi la pagina la cronologia riparte da zero. Le modifiche alle categorie (crea, rinomina, elimina) non si annullano da qui.
- **Spuntare**: tocca il quadratino a sinistra della voce (il nome non spunta); va in «Spuntati». *Rimuovi spuntati* cancella dalla lista tutte le voci spuntate.

## Dove vengono salvati i dati

- **Voci e spunte delle liste condivise**: nell'entità To-do di Home Assistant. Le vedi anche nella pagina *Liste* di HA, nell'app e negli assistenti vocali.
- **Liste private**: nel profilo dell'utente che le ha create (dati utente del frontend di Home Assistant), sincronizzate su tutti i suoi dispositivi.
- **Categoria e quantità di ogni voce**: nella descrizione della voce, come `[cat:Nome categoria][qty:2]` (solo con le liste che supportano la descrizione, come *Lista delle cose da fare locale*). Con le altre liste la categoria viene ricordata nelle impostazioni dell'utente.
- **Elenco e ordine delle categorie**: nelle impostazioni dell'utente Home Assistant (le ritrovi su ogni dispositivo con lo stesso utente). Un altro utente vede comunque le categorie usate dalle voci.
- **Categorie compresse e ordinamento scelto**: nel browser o nell'app del dispositivo.

## Sviluppo

I test dell'integrazione girano con un Home Assistant di prova:

```bash
pip install -r requirements_test.txt
pytest
```
