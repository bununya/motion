import {
  BlockNoteSchema,
  defaultBlockSpecs,
  filterSuggestionItems,
  insertOrUpdateBlockForSlashMenu,
} from "@blocknote/core";
import {
  createCodeBlockSpec,
  createHeadingBlockSpec,
} from "@blocknote/core/blocks";
import { en, es } from "@blocknote/core/locales";
import { codeBlockOptions, syntaxHighlighter } from "@blocknote/code-block";
import {
  useCreateBlockNote,
  createReactBlockSpec,
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { useState, useEffect } from "react";
import {
  File,
  Table2,
  Lightbulb,
  Link,
  SquareFunction,
  PanelsTopLeft,
  Columns2,
} from "lucide-react";
import katex from "katex";
import { Page, flatten, cleanUrl } from "./model";
import { app, useApp } from "./store";
import { readFile, Select, Label } from "./ui";
import { Db } from "./Database";

const callout = createReactBlockSpec(
  {
    type: "callout",
    propSchema: {
      icon: { default: "💡" },
      backgroundColor: { default: "yellow" },
    },
    content: "inline",
  },
  {
    render: ({ block, editor, contentRef }) => (
      <div className="row callout">
        <span contentEditable={false}>
          <input
            key={block.props.icon}
            className="calloutIcon"
            aria-label="Callout icon"
            defaultValue={block.props.icon}
            maxLength={12}
            disabled={!editor.isEditable}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") e.currentTarget.value = block.props.icon;
              if (e.key === "Enter" || e.key === "Escape") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const icon = e.currentTarget.value.trim();
              if (icon && editor.isEditable && icon !== block.props.icon)
                editor.updateBlock(block, { props: { icon } });
              else e.currentTarget.value = block.props.icon;
            }}
          />
        </span>
        <div ref={contentRef} className="grow" />
      </div>
    ),
  },
)();
function Tool({ block, editor }: any) {
  useApp();
  const { kind, data, second, width } = block.props;
  const set = (props: object) =>
    editor.isEditable && editor.updateBlock(block, { props });
  const [editing, E] = useState(!data);
  const target = app.visible.find((x) => x.id === data);
  if (kind === "Columns")
    return (
      <div className="columns">
        <textarea
          value={data}
          placeholder="Left column"
          onChange={(e) => set({ data: e.target.value })}
          style={{ width: width + "%" }}
        />
        <input
          type="range"
          min="15"
          max="85"
          aria-label="Column width"
          value={width}
          onChange={(e) => set({ width: +e.target.value })}
        />
        <textarea
          placeholder="Right column"
          value={second}
          onChange={(e) => set({ second: e.target.value })}
        />
      </div>
    );
  if (kind === "Link to page" || kind === "Linked database")
    return !editing && target ? (
      <div className="tool">
        {kind === "Linked database" && target.db ? (
          <Db p={target} />
        ) : (
          <button onClick={() => app.go(data)}>
            <Link />
            <Label p={target} />
          </button>
        )}
        <button className="muted" onClick={() => E(true)}>
          Change link
        </button>
      </div>
    ) : (
      <Select
        options={{
          "": "Select page",
          ...Object.fromEntries(
            app.visible
              .filter((p) => kind === "Link to page" || p.db)
              .map((p) => [p.id, p.title || "Untitled"]),
          ),
        }}
        value={data}
        set={(data) => {
          set({ data });
          E(false);
        }}
      />
    );
  if (editing)
    return (
      <form
        className="row tool"
        onSubmit={(e) => {
          e.preventDefault();
          E(false);
        }}
      >
        <input
          required
          type={kind === "Equation" ? "text" : "url"}
          placeholder={kind === "Equation" ? "LaTeX equation" : "https://…"}
          value={data}
          onChange={(e) => set({ data: e.target.value })}
        />
        <button>Done</button>
      </form>
    );
  if (kind === "Equation")
    return (
      <button
        onClick={() => E(true)}
        dangerouslySetInnerHTML={{
          __html: katex.renderToString(data, {
            throwOnError: false,
            displayMode: true,
            maxSize: 20,
          }),
        }}
      />
    );
  const url = cleanUrl(data);
  return (
    <div className="tool">
      {url && (
        <iframe
          sandbox="allow-scripts allow-forms"
          src={url}
          title="Embedded content"
          style={{ width: "100%", height: width * 6, resize: "vertical" }}
        />
      )}
      <div className="row">
        <a href={url} target="_blank" rel="noreferrer" className="cut">
          {url || "HTTPS link required"}
        </a>
        <i />
        <button onClick={() => E(true)}>Edit</button>
      </div>
    </div>
  );
}
const tool = createReactBlockSpec(
  {
    type: "tool",
    propSchema: {
      kind: { default: "Embed" },
      data: { default: "" },
      second: { default: "" },
      width: { default: 50 },
    },
    content: "none",
  },
  { render: Tool },
)();
const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    callout,
    tool,
    heading: createHeadingBlockSpec({
      levels: [1, 2, 3, 4],
      allowToggleHeadings: true,
    }),
    codeBlock: createCodeBlockSpec(codeBlockOptions),
  },
});
export const editors = new Map<string, any>();
export function Editor({ p }: { p: Page }) {
  const lang = app.prefs.preferences.lang;
  const editor = useCreateBlockNote(
    {
      schema,
      initialContent: p.blocks.length ? p.blocks : undefined,
      dictionary: lang === "es" ? es : en,
      uploadFile: readFile,
      extensions: [syntaxHighlighter],
    },
    [p.id, lang, app.remoteVersions[p.id]],
  );
  useEffect(() => {
    editors.set(p.id, editor);
    return () => {
      editors.delete(p.id);
    };
  }, [editor]);
  const items = async (query: string) => {
    const custom = (
      title: string,
      icon: React.ReactElement,
      subtext: string,
      onItemClick: () => void,
    ) => ({ title, icon, subtext, group: "Workspace", onItemClick });
    const extra = (
      kind: string,
      icon: React.ReactElement,
      description: string,
    ) =>
      custom(kind, icon, description, () =>
        insertOrUpdateBlockForSlashMenu(editor, {
          type: "tool",
          props: { kind },
        }),
      );
    return filterSuggestionItems(
      [
        ...getDefaultReactSlashMenuItems(editor),
        custom("Page", <File />, "Nest a new page", () => app.add(p.id)),
        custom("Database", <Table2 />, "New table with multiple views", () =>
          app.add(p.id, true),
        ),
        custom("Callout", <Lightbulb />, "Highlight an idea", () =>
          insertOrUpdateBlockForSlashMenu(editor, { type: "callout" }),
        ),
        extra("Link to page", <Link />, "Point to a page in this space"),
        extra("Linked database", <Table2 />, "Show an existing database here"),
        extra("Columns", <Columns2 />, "Two columns of text"),
        extra("Equation", <SquareFunction />, "Display math using LaTeX"),
        extra("Embed", <PanelsTopLeft />, "Show a website in a frame"),
      ],
      query,
    );
  };
  return (
    <BlockNoteView
      editor={editor}
      editable={!p.locked}
      theme={
        document.documentElement.dataset.theme === "Light" ? "light" : "dark"
      }
      slashMenu={false}
      onChange={() => {
        const current = app.find(p.id);
        if (!current || current.locked) return;
        const dates = new Map(
          flatten(current.blocks)
            .filter((b) => b.props?.due)
            .map((b) => [b.id, b.props.due]),
        );
        const preserve = (blocks: any[]): any[] =>
          blocks.map((b) => ({
            ...b,
            props: dates.has(b.id)
              ? { ...b.props, due: dates.get(b.id) }
              : b.props,
            children: preserve(b.children || []),
          }));
        app.patch(p.id, { blocks: preserve(editor.document) });
      }}
    >
      <SuggestionMenuController triggerCharacter="/" getItems={items} />
    </BlockNoteView>
  );
}
