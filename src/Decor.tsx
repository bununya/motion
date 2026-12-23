import { useState, useMemo } from "react";
import emoji from "emojibase-data/en/compact.json";
import messages from "emojibase-data/en/messages.json";
import { Check, Palette, Search } from "lucide-react";
import { Icon, icons, Upload, EmojiPaint, Modal } from "./ui";
import { gallery, plates } from "./gallery";
import { app } from "./store";
import { Page, Style, imageUrl, cleanUrl } from "./model";

const palette = [
  "#e34a4a",
  "#f58839",
  "#eab534",
  "#3cba78",
  "#38a8c6",
  "#487bf9",
  "#9561e5",
  "#ea71aa",
  "#ffffff",
  "#292929",
];
function Tint({
  value,
  set,
  reset = true,
}: {
  value: string;
  set: (v: string) => void;
  reset?: boolean;
}) {
  return (
    <div className="row wrap tints">
      {reset && (
        <button
          type="button"
          className={!value ? "selected" : ""}
          onClick={() => set("")}
        >
          Original
        </button>
      )}
      {palette.map((c) => (
        <button
          type="button"
          key={c}
          aria-label={"Tint " + c}
          aria-pressed={value === c}
          onClick={() => set(c)}
          style={{ backgroundColor: c }}
        />
      ))}
      <label className="customTint" title="Custom color">
        <Palette />
        <input
          type="color"
          aria-label="Custom color"
          value={value || "#487bf9"}
          onChange={(e) => set(e.target.value)}
        />
      </label>
    </div>
  );
}
const entries = emoji.filter((e) => e.group !== undefined);
const asEmoji = (symbol: string, tint: string) =>
  tint ? "emoji|" + symbol + "|" + tint : symbol;
function EmojiGrid({
  symbol,
  select,
}: {
  symbol: string;
  select: (s: string) => void;
}) {
  const [query, Q] = useState(""),
    [group, G] = useState("All"),
    [tone, T] = useState(0);
  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter(
        (e) =>
          (group === "All" || e.group === Number(group)) &&
          (!q ||
            [e.label, e.unicode, ...(e.tags || [])]
              .join(" ")
              .toLowerCase()
              .includes(q)),
      )
      .flatMap((e) => {
        const skins = e.skins || [];
        if (tone === 6) return [e, ...skins];
        return [
          tone
            ? skins.find((s) =>
                s.hexcode.includes((0x1f3fa + tone).toString(16).toUpperCase()),
              ) || e
            : e,
        ];
      });
  }, [group, query, tone]);
  return (
    <>
      <div className="row emojiSearch">
        <div className="row search grow">
          <Search />
          <input
            aria-label="Search emoji"
            placeholder="Search emoji"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
        </div>
        <select
          aria-label="Emoji category"
          value={group}
          onChange={(e) => G(e.target.value)}
        >
          <option>All</option>
          {messages.groups.map((g) => (
            <option key={g.order} value={g.order}>
              {g.message}
            </option>
          ))}
        </select>
        <select
          aria-label="Skin tone"
          value={tone}
          onChange={(e) => T(+e.target.value)}
        >
          {["👋", "👋🏻", "👋🏼", "👋🏽", "👋🏾", "👋🏿", "All tones"].map((v, i) => (
            <option key={v} value={i}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div key={group + query + tone} className="emojiGrid">
        {hits.map((e) => (
          <button
            type="button"
            title={e.label}
            aria-label={e.label}
            aria-pressed={e.unicode === symbol}
            key={e.hexcode}
            onClick={() => select(e.unicode)}
          >
            {e.unicode}
          </button>
        ))}
        {!hits.length && <small>No matching emoji</small>}
      </div>
    </>
  );
}
export function IconLibrary({
  initial,
  save,
  workspace = false,
}: {
  initial: string;
  save: (s: string) => void;
  workspace?: boolean;
}) {
  const [kind, key, c] = initial.split("|");
  const [icon, I] = useState(kind === "icon" ? key : ""),
    [symbol, S] = useState(
      kind === "emoji"
        ? key
        : kind === "icon" || initial.startsWith("data:")
          ? ""
          : initial,
    ),
    [tint, T] = useState(c || "");
  const choice = icon
    ? "icon|" + icon + "|" + (tint || "currentColor")
    : asEmoji(symbol, tint);
  return (
    <div className="stack">
      <div className="row">
        <div className="iconPreview">
          {icon || symbol ? <Icon value={choice} size={34} /> : <span>?</span>}
        </div>
        <b>
          {icon ||
            entries.find((e) => e.unicode === symbol)?.label ||
            "Choose an emoji"}
        </b>
        <i />
        {!workspace && <Upload set={save} />}
        {!workspace && initial && (
          <button type="button" onClick={() => save("")}>
            Remove
          </button>
        )}
      </div>
      <EmojiGrid
        symbol={symbol}
        select={(s) => {
          S(s);
          I("");
        }}
      />
      {!workspace && (
        <div className="row wrap lineIcons">
          {Object.keys(icons).map((k) => (
            <button
              type="button"
              key={k}
              title={k}
              onClick={() => {
                I(k);
                S("");
              }}
            >
              <Icon value={"icon|" + k + "|" + (tint || "currentColor")} />
            </button>
          ))}
        </div>
      )}
      <Tint value={tint} set={T} />
      <div className="row">
        <input
          aria-label="Paste emoji"
          placeholder="Or paste an emoji"
          maxLength={32}
          value={symbol}
          onChange={(e) => {
            S(e.target.value.replaceAll("|", "").trim());
            I("");
          }}
        />
        <button
          type="button"
          className="primary"
          disabled={!icon && !symbol}
          onClick={() => save(choice)}
        >
          Use icon
        </button>
      </div>
    </div>
  );
}

const gradients = ["ice", "dusk", "mist", "bloom", "sand", "night"];
const art = gallery.flatMap((work, i) =>
  plates[i] ? [work, plates[i]] : [work],
);
const choices = art.map(([id, title, subject, y]) => ({
  id,
  title,
  subject,
  y,
  src: "./covers/" + id + (plates.some((p) => p[0] === id) ? ".svg" : ".jpg"),
}));
const subjects = [
  "All subjects",
  "Nature",
  "Birds",
  "Lab",
  "Math",
  "English",
  "History",
  "Geography",
  "Science",
  "Biology",
  "Chemistry",
  "Physics",
  "Computer science",
  "Astronomy",
  "Spanish",
  "French",
  "Languages",
  "Music",
  "Art",
  "PE",
  "Economics",
];
type Decoration = Pick<Style, "cover" | "position" | "tint" | "mono">;
export function CoverArt({ look }: { look: Decoration }) {
  const { cover, position, tint, mono } = look;
  const pattern = cover.startsWith("pattern|");
  const [, symbol, color, bg] = pattern ? cover.split("|") : [];
  const source = choices.find((x) => x.id === cover)?.src || imageUrl(cover);
  return (
    <div aria-hidden className="artFrame">
      <div
        className={"artLayer " + (gradients.includes(cover) ? cover : "")}
        style={{
          backgroundPosition: "center " + position + "%",
          backgroundImage: source ? 'url("' + source + '")' : undefined,
          filter: mono ? "grayscale(1)" : undefined,
          backgroundColor: pattern ? bg : undefined,
        }}
      >
        {pattern && (
          <div className="pattern" style={{ top: (position - 50) * 1.2 - 180 }}>
            <EmojiPaint color={color}>
              {Array.from({ length: 14 }, (_, i) => (
                <div key={i}>
                  {Array.from({ length: 24 }, (_, j) => (
                    <span key={j}>{symbol}</span>
                  ))}
                </div>
              ))}
            </EmojiPaint>
          </div>
        )}
      </div>
      {tint && !pattern && (
        <div className="artTint" style={{ backgroundColor: tint }} />
      )}
    </div>
  );
}
export function CoverLibrary({ p }: { p: Page }) {
  const [look, L] = useState<Decoration>(() =>
    p.style.cover
      ? {
          cover: p.style.cover,
          position: p.style.position,
          tint: p.style.tint,
          mono: p.style.mono,
        }
      : { cover: "orbits", position: 50 },
  );
  const [tab, B] = useState(
      look.cover.startsWith("pattern|")
        ? "Emoji"
        : look.mono
          ? "Black & white"
          : "Gallery",
    ),
    [q, Q] = useState(""),
    [subject, F] = useState("All subjects"),
    [url, U] = useState("");
  const [, s = "⭐", ink = "", paper = "#243150"] = look.cover.startsWith(
    "pattern|",
  )
    ? look.cover.split("|")
    : [];
  const pattern = (a = s, b = ink, c = paper) =>
    L({ cover: ["pattern", a, b, c].join("|"), position: 50 });
  function change(id: string, y = 50) {
    L({
      cover: id,
      position: y,
      mono: tab === "Black & white",
      tint: look.tint,
    });
  }
  function save(value: Decoration) {
    app.patch(p.id, { style: { ...p.style, mono: false, tint: "", ...value } });
    app.show();
  }
  const results = choices.filter(
    (a) =>
      (subject === "All subjects" ||
        a.subject.split(" • ").includes(subject) ||
        (subject === "Science" &&
          /science|Biology|Physics|Chemistry|Astronomy|\bLab\b/i.test(a.subject))) &&
      (a.title + " " + a.subject).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <Modal title="Cover" wide>
      <div className="bannerPreview">
        <CoverArt look={look} />
      </div>
      <div className="row wrap coverTabs">
        {[
          "Gallery",
          "Black & white",
          "Emoji",
          "Gradients",
          "Upload or link",
        ].map((t) => (
          <button
            key={t}
            className={t === tab ? "selected" : ""}
            onClick={() => {
              B(t);
              if (t === "Emoji") pattern();
              else if (t === "Gradients")
                change(gradients.includes(look.cover) ? look.cover : "ice");
              else if (t === "Gallery" || t === "Black & white")
                L({
                  ...look,
                  cover: look.cover.startsWith("pattern|")
                    ? "orbits"
                    : look.cover,
                  mono: t === "Black & white",
                  tint: "",
                });
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Emoji" ? (
        <>
          <EmojiGrid symbol={s} select={(v) => pattern(v)} />
          <div className="row wrap">
            <b>Emoji color</b>
            <Tint value={ink} set={(v) => pattern(s, v)} />
          </div>
          <div className="row wrap">
            <b>Background</b>
            <Tint value={paper} reset={false} set={(v) => pattern(s, ink, v)} />
          </div>
        </>
      ) : (
        <>
          {tab === "Upload or link" ? (
            <div className="row">
              <Upload set={(v) => change(v)} />
              <input
                placeholder="https://…"
                value={url}
                onChange={(e) => U(e.target.value)}
              />
              <button
                disabled={!cleanUrl(url)}
                onClick={() => change(cleanUrl(url))}
              >
                Use link
              </button>
            </div>
          ) : tab === "Gradients" ? (
            <div className="covers">
              {gradients.map((k) => (
                <button
                  key={k}
                  className={k}
                  title={k}
                  onClick={() => change(k)}
                />
              ))}
            </div>
          ) : (
            <>
              <div className="row">
                <div className="row grow search">
                  <Search />
                  <input
                    placeholder="Search banners or subjects"
                    value={q}
                    onChange={(e) => Q(e.target.value)}
                  />
                </div>
                <select
                  aria-label="School subject"
                  value={subject}
                  onChange={(e) => F(e.target.value)}
                >
                  {subjects.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </div>
              <div className="galleryGrid" key={q + subject}>
                {results.map((a) => (
                  <button
                    key={a.id}
                    title={a.title + " · " + a.subject}
                    aria-pressed={look.cover === a.id}
                    onClick={() => change(a.id, a.y)}
                  >
                    <img
                      loading="lazy"
                      alt=""
                      src={a.src}
                      style={{
                        objectPosition: "center " + a.y + "%",
                        filter:
                          tab === "Black & white" ? "grayscale(1)" : undefined,
                      }}
                    />
                    <span className="cut">{a.title}</span>
                    <small className="cut">{a.subject}</small>
                  </button>
                ))}
                {!results.length && <small>No matching covers</small>}
              </div>
            </>
          )}
          <div className="row wrap">
            <b>Tint</b>
            <Tint
              value={look.tint || ""}
              set={(v) => L({ ...look, tint: v })}
            />
          </div>
        </>
      )}
      <div className="row">
        {p.style.cover && (
          <button
            className="destructive"
            onClick={() => save({ cover: "", position: 50 })}
          >
            Remove
          </button>
        )}
        <i />
        <button onClick={() => app.show()}>Cancel</button>
        <button className="primary" onClick={() => save(look)}>
          <Check /> Apply cover
        </button>
      </div>
    </Modal>
  );
}
