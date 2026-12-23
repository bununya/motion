import "@fontsource/noto-color-emoji";
import {
  useId,
  useEffect,
  useState,
  ReactNode,
  ButtonHTMLAttributes,
} from "react";
import {
  X,
  FileText,
  BookOpen,
  Globe,
  FlaskConical,
  GraduationCap,
  Music,
  Heart,
  Sun,
  Leaf,
  Star,
  House,
  Folder,
  Code,
  Camera,
  Flag,
} from "lucide-react";
import { Page, imageUrl } from "./model";
import { app } from "./store";
export const icons = {
  BookOpen,
  Globe,
  FlaskConical,
  GraduationCap,
  Music,
  Heart,
  Sun,
  Leaf,
  Star,
  House,
  Folder,
  Code,
  Camera,
  Flag,
};
// Map luminance to shades of the chosen color while retaining detail.
export function EmojiPaint({
  color,
  children,
}: {
  color?: string;
  children: ReactNode;
}) {
  const id = useId().replaceAll(":", "");
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return <>{children}</>;
  const shades = [1, 3, 5].map(
    (i) => parseInt(color.slice(i, i + 2), 16) / 255,
  );
  return (
    <>
      <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <filter id={id} colorInterpolationFilters="sRGB">
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              {[...shades].map((v, i) => {
                const Fn = (["feFuncR", "feFuncG", "feFuncB"] as const)[i];
                return (
                  <Fn
                    key={i}
                    type="table"
                    tableValues={["0", v * 0.62, v, v + 0.45 * (1 - v)].join(
                      " ",
                    )}
                  />
                );
              })}
            </feComponentTransfer>
          </filter>
        </defs>
      </svg>
      <span style={{ filter: "url(#" + id + ")", display: "inline-block" }}>
        {children}
      </span>
    </>
  );
}
export function Icon({
  value = "",
  size = 17,
}: {
  value?: string;
  size?: number;
}) {
  const [type, name, color] = value.split("|");
  if (type === "emoji")
    return (
      <span className="emoji" style={{ fontSize: size }}>
        <EmojiPaint color={color}>{name}</EmojiPaint>
      </span>
    );
  if (type === "icon" && Object.hasOwn(icons, name)) {
    const I = icons[name as keyof typeof icons];
    return <I size={size} color={color} />;
  }
  if (value.startsWith("data:"))
    return (
      <img
        width={size}
        height={size}
        src={imageUrl(value)}
        alt=""
        style={{ objectFit: "cover", borderRadius: "15%" }}
      />
    );
  return value ? (
    <span className="emoji" style={{ fontSize: size }}>
      {value}
    </span>
  ) : (
    <FileText size={size} />
  );
}
export function Label({ p }: { p: Page }) {
  return (
    <>
      <Icon value={p.style.icon} />
      <span className="cut">{p.title || "Untitled"}</span>
    </>
  );
}
export function Btn({
  title,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button title={title} aria-label={title} {...props}>
      {children}
    </button>
  );
}
export function Modal({
  title,
  children,
  close = () => app.show(),
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
  wide?: boolean;
}) {
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className={"modal " + (wide ? "large" : "")}
        role="dialog"
        aria-label={title}
      >
        <div className="row modalTitle">
          <strong>{title}</strong>
          <i />
          <Btn title="Close" onClick={close}>
            <X />
          </Btn>
        </div>
        {children}
      </section>
    </div>
  );
}
export function Row({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="row setting">
      <span>{label}</span>
      <i />
      {children}
    </div>
  );
}
export function Switch({
  label,
  value,
  set,
}: {
  label: string;
  value: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <Row label={label}>
      <button
        role="switch"
        aria-checked={value}
        aria-label={label}
        className={"toggle " + (value ? "on" : "")}
        onClick={() => set(!value)}
      >
        <b />
      </button>
    </Row>
  );
}
export function Select({
  value,
  options,
  set,
  label,
}: {
  value: string;
  options: string[] | Record<string, string>;
  set: (v: string) => void;
  label?: string;
}) {
  return (
    <select
      aria-label={label || value}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {(Array.isArray(options)
        ? options.map((k) => [k, k])
        : Object.entries(options)
      ).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}
export function Color({
  value,
  set,
}: {
  value: string;
  set: (v: string) => void;
}) {
  const [draft, edit] = useState(value);
  useEffect(() => edit(value), [value]);
  return (
    <div className="row">
      <input
        type="color"
        aria-label="Pick a color"
        value={value}
        onChange={(e) => {
          set(e.target.value);
          edit(e.target.value);
        }}
      />
      <input
        className="short"
        aria-label="Hex color"
        value={draft}
        onChange={(e) => {
          edit(e.target.value);
          if (/^#[0-9a-f]{6}$/i.test(e.target.value)) set(e.target.value);
        }}
        onBlur={() => edit(value)}
      />
    </div>
  );
}
export function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (file.size > 8 * 1024 * 1024)
      return reject(Error("Choose a file under 8 MB."));
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
export function Upload({ set }: { set: (v: string) => void }) {
  return (
    <label className="upload">
      Upload image
      <input
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) readFile(file).then(set).catch(app.error);
        }}
      />
    </label>
  );
}
export function download(name: string, data: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function drag(
  e: React.PointerEvent,
  move: (dx: number, dy: number) => void,
) {
  e.preventDefault();
  const fn = (p: PointerEvent) =>
    move(p.clientX - e.clientX, p.clientY - e.clientY);
  window.addEventListener("pointermove", fn);
  const stop = () => {
    window.removeEventListener("pointermove", fn);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
  };
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
}
