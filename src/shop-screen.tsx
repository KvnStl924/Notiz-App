import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { FileText, House, Plus, ShoppingBasket, ShoppingCart, Trash2, Utensils } from 'lucide-preact';
import { isDone, type ShopItem } from './model';
import { shop, store, usePortions, useShopping } from './store';
import { productOf, sortByAisle } from './foods';
import { markInNote } from './note-shop';
import { AutoText, Sheet, SwipeRow, useScrolled } from './ui';

function Pill(props: { active: boolean; tone: 'home' | 'bought'; icon: ComponentChildren; onClick: () => void; children: string }) {
  return (
    <button
      class={`pill ${props.tone}` + (props.active ? ' on' : '')}
      aria-pressed={props.active}
      onClick={props.onClick}
    >
      {props.icon}
      {props.children}
    </button>
  );
}

function Row(props: { item: ShopItem; focus: boolean }) {
  const { item } = props;
  const custom = item.recipeId === null;
  // Genau das Produkt, das Kevin kauft (wie auf der Packung)
  const product = productOf(item.name);
  const toggle = (k: 'home' | 'bought') => {
    item[k] = !item[k];
    shop.save(item);
    markInNote(store, item); // Haken auch in der Notiz zeigen
  };
  return (
    <SwipeRow class={'shop-wrap' + (isDone(item) ? ' done' : '')} onDelete={() => shop.remove(item.id)}>
      <div class={'shop-row' + (isDone(item) ? ' done' : '')}>
        <div class="shop-line">
          {custom ? (
            <AutoText
              class="shop-name"
              value={item.name}
              placeholder="Artikel"
              autoFocus={props.focus}
              singleLine
              enterKeyHint="done"
              onInput={(v) => {
                item.name = v;
                shop.save(item);
              }}
              onBlur={() => {
                if (!item.name.trim()) shop.remove(item.id);
              }}
            />
          ) : (
            <div class="shop-name">{item.name}</div>
          )}
          {item.amount && <div class="shop-amount">{item.amount}</div>}
        </div>
        {product && <div class="shop-product">{product}</div>}
        <div class="pills">
          <Pill active={item.home} tone="home" icon={<House size={16} strokeWidth={2.2} />} onClick={() => toggle('home')}>
            Zuhause
          </Pill>
          <Pill active={item.bought} tone="bought" icon={<ShoppingBasket size={16} strokeWidth={2.2} />} onClick={() => toggle('bought')}>
            Gekauft
          </Pill>
        </div>
      </div>
    </SwipeRow>
  );
}

export function ShopScreen() {
  const items = useShopping();
  const portions = usePortions();
  const { scrolled, onScroll } = useScrolled();
  const [confirmClear, setConfirmClear] = useState(false);
  /** Rezept (Abschnitt), dessen Zutaten nach Rückfrage gelöscht werden sollen */
  const [confirmGroup, setConfirmGroup] = useState<{ key: string; title: string; recipe: boolean } | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  // Beim Verlassen leere eigene Einträge entfernen
  useEffect(() => () => shop.removeWhere((i) => i.recipeId === null && !i.name.trim()), []);

  const done = items.filter(isDone).length;

  // Gruppen: je Rezept ein Abschnitt (in der Reihenfolge des Hinzufügens), eigene Einträge zuletzt
  const groups: { key: string; title: string; recipe: boolean; items: ShopItem[] }[] = [];
  for (const i of items) {
    const key = i.recipeId ?? '_own';
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = {
        key,
        title: i.recipeId ? store.get(i.recipeId)?.title || i.recipeTitle || 'Rezept' : 'Eigene Einträge',
        recipe: i.recipeId !== null,
        items: [],
      };
      groups.push(g);
    }
    g.items.push(i);
  }
  groups.sort((a, b) => Number(!a.recipe) - Number(!b.recipe));
  // Innerhalb einer Gruppe in Supermarkt-Reihenfolge (Obst und Gemüse zuerst, Tiefkühl zuletzt); abgehakte Posten wandern nicht
  // Ein gerade neu angelegter Eintrag bleibt beim Tippen unten stehen, damit er nicht wegspringt
  for (const g of groups) {
    const typing = g.items.filter((i) => i.id === focusId);
    g.items = [...sortByAisle(g.items.filter((i) => i.id !== focusId), (i) => i.name, (i) => i.amount), ...typing];
  }

  return (
    <div class={scrolled ? 'scrolled' : ''} style={{ display: 'contents' }}>
      <div class="navbar">
        <div class="navbar-bg" />
        <div class="nav-title">Einkauf</div>
        <span />
        <div class="glass" style={{ borderRadius: '22px', display: 'flex' }}>
          {/* Feste Knöpfe statt Menü: Erledigte entfernen, Liste leeren */}
          <button
            class="nav-btn round tint"
            aria-label="Erledigte entfernen"
            title="Erledigte entfernen"
            disabled={done === 0}
            onClick={() => shop.removeWhere(isDone)}
          >
            <ShoppingBasket size={22} />
          </button>
          <button
            class="nav-btn round danger"
            aria-label="Liste leeren"
            title="Liste leeren"
            disabled={items.length === 0}
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 size={21} />
          </button>
          <button
            class="nav-btn round tint"
            aria-label="Eigenen Eintrag hinzufügen"
            onClick={() => setFocusId(shop.addCustom().id)}
          >
            <Plus size={24} strokeWidth={2.2} />
          </button>
        </div>
      </div>

      <div class={'scroll' + (scrolled ? ' scrolled' : '')} onScroll={onScroll}>
        <h1 class="large-title" style={{ marginBottom: '4px' }}>
          Einkauf
        </h1>
        {items.length > 0 && (
          <p class="shop-summary">{done === items.length ? 'Alles erledigt' : `${done} von ${items.length} erledigt`}</p>
        )}

        {items.length === 0 ? (
          <div class="empty">
            <ShoppingCart size={46} strokeWidth={1.4} />
            <h3>Die Einkaufsliste ist leer</h3>
            <p>Öffne ein Rezept und tippe auf „Zur Einkaufsliste hinzufügen“. Mit dem Plus legst du eigene Einträge an.</p>
          </div>
        ) : (
          groups.map((g) => {
            const n = g.recipe ? portions.shopped(g.key)?.n : undefined;
            return (
            <section key={g.key}>
              <header class="shop-head">
                <span class="shop-head-title">
                  {g.recipe && (store.get(g.key)?.type === 'note' ? <FileText size={15} /> : <Utensils size={15} />)}
                  {g.title}
                  {n !== undefined && ` · ${n} ${n === 1 ? 'Portion' : 'Portionen'}`}
                </span>
                <span class="shop-head-side">
                  {g.items.filter(isDone).length}/{g.items.length}
                  <button
                    class="shop-head-del"
                    aria-label={`${g.title} aus der Einkaufsliste löschen`}
                    title="Nur diesen Abschnitt löschen"
                    onClick={() => setConfirmGroup({ key: g.key, title: g.title, recipe: g.recipe })}
                  >
                    <Trash2 size={18} />
                  </button>
                </span>
              </header>
              <div class="group glass">
                {g.items.map((i) => (
                  <Row key={i.id} item={i} focus={focusId === i.id} />
                ))}
              </div>
            </section>
            );
          })
        )}
        {items.length > 0 && <p class="section-footer">Zuhause = habe ich schon. Gekauft = im Laden erledigt. Nach links wischen zum Löschen.</p>}
      </div>

      {confirmGroup && (
        <Sheet
          title={
            confirmGroup.recipe
              ? store.get(confirmGroup.key)?.type === 'note'
                ? `Die Einträge aus „${confirmGroup.title}“ werden von der Einkaufsliste gelöscht. Die Notiz bleibt.`
                : `Die Zutaten von „${confirmGroup.title}“ werden von der Einkaufsliste gelöscht. Das Rezept bleibt.`
              : 'Alle eigenen Einträge werden von der Einkaufsliste gelöscht.'
          }
          actions={[
            {
              label: confirmGroup.recipe ? 'Von der Liste löschen' : 'Eigene Einträge löschen',
              destructive: true,
              onSelect: () => shop.removeWhere((i) => (i.recipeId ?? '_own') === confirmGroup.key),
            },
          ]}
          onClose={() => setConfirmGroup(null)}
        />
      )}
      {confirmClear && (
        <Sheet
          title="Die ganze Einkaufsliste wird gelöscht."
          actions={[{ label: 'Liste leeren', destructive: true, onSelect: () => shop.removeWhere(() => true) }]}
          onClose={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
}
