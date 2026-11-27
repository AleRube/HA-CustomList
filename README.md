# Custom List Card

Card per Home Assistant per la lista della spesa (e qualsiasi altra lista), costruita sulle entità **To-do** di Home Assistant.

<img src="docs/screenshot.png" alt="Custom List Card con le voci simili proposte" width="420">

- Scrivi cosa ti serve e premi **Aggiungi** (o Invio).
- **Niente doppioni**: se la voce c'è già non viene riscritta; se era spuntata torna da prendere.
- **Voci simili**: se scrivi «carote» e in lista ci sono «Carote rosse» e «Carote gialle», la card te le propone e scegli tu se riprendere una di quelle o aggiungere solo «Carote».
- **Categorie** assegnate in automatico (frutta e verdura, latticini, dispensa…) oppure scelte a mano.
- **Categorie personalizzabili**: le crei, rinomini, elimini e metti nell'ordine dei reparti del tuo supermercato.
- **Nel carrello**: le voci spuntate escono dalla loro categoria e finiscono in una sezione unica, sempre chiusa. Se le togli la spunta o le riaggiungi, tornano nella loro categoria.
- Categorie **comprimibili** una per una o tutte insieme con «Comprimi tutto».
- Ordinamento **per categorie** o **alfabetico (A–Z)**.
- Più liste nella stessa card (Spesa, Ferramenta, Farmacia…), con il numero di cose ancora da prendere.
- **Liste condivise o private**: chi crea una lista sceglie se la vedono e la modificano tutti gli utenti di casa, oppure se la vede solo lui.
- Segue il tema di Home Assistant (chiaro e scuro).

## Requisiti

- Home Assistant 2024.6 o successivo.
- Almeno un'entità `todo.*`. Consigliata l'integrazione **Lista delle cose da fare locale** (*Local To-do*): salva anche la categoria di ogni voce, così la vedono tutti i dispositivi e tutti gli utenti.

Per creare una lista: *Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Lista delle cose da fare locale* e dai un nome (es. «Spesa»). Ripeti per ogni lista che vuoi.

## Installazione

### Con HACS

1. HACS → menu ⋮ in alto a destra → **Repository personalizzati**.
2. Repository: `https://github.com/AleRube/HA-CustomList`, tipo **Dashboard**.
3. Cerca **Custom List Card**, installala e ricarica la pagina del browser.

### A mano

1. Copia `dist/ha-custom-list.js` in `config/www/`.
2. *Impostazioni → Dashboard → menu ⋮ → Risorse → Aggiungi risorsa*: URL `/local/ha-custom-list.js`, tipo **Modulo JavaScript**.
3. Ricarica la pagina del browser.

## Liste condivise e private

Con **+ Lista** crei una nuova lista e scegli come farla:

<img src="docs/liste.png" alt="Liste condivise e lista privata con il lucchetto" width="420">

| | Condivisa | Privata |
|---|---|---|
| Chi la vede e la modifica | Tutti gli utenti di Home Assistant | Solo l'utente che l'ha creata |
| Dove viene salvata | Come lista To-do (integrazione *Lista delle cose da fare locale*) | Nel profilo Home Assistant dell'utente |
| Chi può crearla | Solo un amministratore | Qualsiasi utente |
| Visibile anche nella pagina *Liste* di HA, nell'app e negli assistenti vocali | Sì | No, solo in questa card |

- Le liste private hanno il lucchetto accanto al nome. Dal pulsante **Lista** in fondo alla card le rinomini o le elimini.
- Le liste condivise si eliminano da *Impostazioni → Dispositivi e servizi → Lista delle cose da fare locale*.
- Gli altri utenti non vedono le liste private né nella card né tramite l'interfaccia di Home Assistant. Restano comunque salvate nei file di configurazione sul server, quindi chi ha accesso a quei file (per esempio con l'add-on File editor o Samba) può leggerle.
- Per vedere subito nella card le nuove liste condivise create con **+ Lista**, non impostare `entities` (la card mostra allora tutte le liste To-do).

## Configurazione

```yaml
type: custom:custom-list-card
title: Liste
```

Oppure, per mostrare solo alcune liste condivise:

```yaml
type: custom:custom-list-card
title: Liste
entities:
  - todo.spesa
  - entity: todo.ferramenta
    name: Ferramenta
```

| Opzione | Descrizione |
|---|---|
| `title` | Titolo della card (predefinito «Liste»). |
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

- **Aggiungere**: scrivi e premi *Aggiungi*. Con «Categoria: Automatica» la card sceglie la categoria in base al nome; puoi sceglierla tu dal menu.
- **Nuova categoria**: dal menu Categoria scegli *+ Nuova categoria…*, oppure usa il pulsante **Categorie** in fondo alla card.
- **Spostare una voce** in un'altra categoria: tocca l'icona della cartella accanto alla voce. La card se lo ricorda: se in futuro riaggiungi la stessa voce, finisce nella stessa categoria.
- **Gestire le categorie** (pulsante *Categorie*): frecce per l'ordine, matita per rinominare, ✕ per eliminare (va toccata due volte; le voci passano in «Altro»). «Altro» resta sempre in fondo.
- **Spuntare**: tocca la voce; va in «Nel carrello». *Rimuovi spuntati* cancella dalla lista tutte le voci già prese.

## Dove vengono salvati i dati

- **Voci e spunte delle liste condivise**: nell'entità To-do di Home Assistant. Le vedi anche nella pagina *Liste* di HA, nell'app e negli assistenti vocali.
- **Liste private**: nel profilo dell'utente che le ha create (dati utente del frontend di Home Assistant), sincronizzate su tutti i suoi dispositivi.
- **Categoria di ogni voce**: nella descrizione della voce, come `[cat:Nome categoria]` (solo con le liste che supportano la descrizione, come *Lista delle cose da fare locale*). Con le altre liste la categoria viene ricordata nelle impostazioni dell'utente.
- **Elenco e ordine delle categorie**: nelle impostazioni dell'utente Home Assistant (le ritrovi su ogni dispositivo con lo stesso utente). Un altro utente vede comunque le categorie usate dalle voci.
- **Categorie compresse e ordinamento scelto**: nel browser o nell'app del dispositivo.
