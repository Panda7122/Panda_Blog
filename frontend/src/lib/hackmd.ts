/**
 * 支援 HackMD 風格的 Markdown 擴充語法：
 *
 * :::info / :::success / :::warning / :::danger   → 彩色提示框
 * :::spoiler 標題                                  → 可摺疊區塊
 * [TOC]                                            → 自動目錄（h1–h3）
 *
 * 另外在後台預覽時替每個區塊標上原始碼行號（data-line），讓編輯器和預覽能同步捲動。
 */
import type { Paragraph, Parent as MdParent, PhrasingContent, Root as MdRoot, RootContent } from 'mdast';
import type { ContainerDirective, LeafDirective, TextDirective } from 'mdast-util-directive';
import type { Element, ElementContent, Root as HRoot } from 'hast';

export const BOX_KINDS = ['info', 'success', 'warning', 'danger'] as const;

/** 行首空白的寬度（Tab 算 4 格） */
function indentWidth(ws: string): number {
  let w = 0;
  for (const c of ws) w = c === '\t' ? w + 4 - (w % 4) : w + 1;
  return w;
}

/**
 * 前處理（不改變行數）：
 * - HackMD 的 `:::spoiler 標題` 轉成 remark-directive 的 `:::spoiler[標題]`
 * - 清單縮排放寬：Markdown 標準要求子項目縮排到父項目文字的位置（`1. ` 要 3 格），
 *   這裡只要比父項目多縮 2 格以上（或一個 Tab）就當成子項目，自動補齊縮排
 */
export function preprocessHackmd(src: string): string {
  let fence: { ch: string; len: number; shift: number } | null = null;
  // 目前所在的清單項目：原始的符號位置、原始/調整後的文字起點
  const stack: { orig: number; origContent: number; content: number }[] = [];
  const top = () => stack[stack.length - 1];

  return src
    .split('\n')
    .map((line) => {
      const ws = /^[ \t]*/.exec(line)![0];
      const rest = line.slice(ws.length);
      const width = indentWidth(ws);
      const reindent = (n: number) => (n === width && !ws.includes('\t') ? line : ' '.repeat(n) + rest);

      // 程式碼區塊裡面不動，只跟著開頭那行一起位移
      if (fence) {
        const f = /^(`{3,}|~{3,})\s*$/.exec(rest);
        if (f && f[1][0] === fence.ch && f[1].length >= fence.len) {
          const shift = fence.shift;
          fence = null;
          return reindent(width + shift);
        }
        return reindent(Math.max(0, width + fence.shift));
      }
      if (!rest) return line;

      const item = /^([-*+]|\d{1,9}[.)])([ \t]+|$)/.exec(rest);
      while (stack.length && width < top().orig + 2) stack.pop();
      let target = width;
      if (item) {
        if (stack.length) target = top().content;
        const markLen = item[1].length + Math.max(1, item[2].length);
        stack.push({ orig: width, origContent: width + markLen, content: target + markLen });
      } else if (stack.length) {
        target = top().content + Math.max(0, width - top().origContent);
      }

      const f = /^(`{3,}|~{3,})(.*)$/.exec(rest);
      if (f) {
        fence = { ch: f[1][0], len: f[1].length, shift: target - width };
        return reindent(target);
      }
      const m = /^:::\s*(info|success|warning|danger|spoiler)\s+([^[{].*?)\s*$/.exec(rest);
      if (m) return ' '.repeat(target) + `:::${m[1]}[${m[2].replace(/[[\]]/g, '\\$&')}]`;
      return reindent(target);
    })
    .join('\n');
}

type Directive = ContainerDirective | LeafDirective | TextDirective;

function plainText(nodes: readonly { type: string; value?: string; children?: unknown[] }[]): string {
  return nodes
    .map((n) => (typeof n.value === 'string' ? n.value : n.children ? plainText(n.children as never) : ''))
    .join('');
}

/** 不是我們支援的 directive（例如內文的「key:value」被誤判成 :value）就還原成原本的文字 */
function directiveSource(d: Directive): string {
  const marks = d.type === 'textDirective' ? ':' : d.type === 'leafDirective' ? '::' : ':::';
  const label = d.children.length ? `[${plainText(d.children as never)}]` : '';
  const attrs = Object.entries(d.attributes ?? {});
  const attrText = attrs.length ? `{${attrs.map(([k, v]) => (v ? `${k}="${v}"` : k)).join(' ')}}` : '';
  return `${marks}${d.name}${label}${attrText}`;
}

function isLabel(n: RootContent | undefined): n is Paragraph {
  return n?.type === 'paragraph' && !!(n.data as { directiveLabel?: boolean } | undefined)?.directiveLabel;
}

function transformContainer(d: ContainerDirective): RootContent {
  const label = isLabel(d.children[0]) ? (d.children[0] as Paragraph) : undefined;

  if ((BOX_KINDS as readonly string[]).includes(d.name)) {
    d.data = { hName: 'div', hProperties: { className: ['hk-box', `hk-${d.name}`] } };
    if (label) label.data = { ...label.data, hName: 'p', hProperties: { className: ['hk-box-title'] } };
    return d;
  }
  if (d.name === 'spoiler') {
    d.data = { hName: 'details', hProperties: { className: ['hk-spoiler'] } };
    if (label) label.data = { ...label.data, hName: 'summary' };
    else d.children.unshift({ type: 'paragraph', data: { hName: 'summary' }, children: [{ type: 'text', value: '點擊展開' }] });
    return d;
  }
  // 不認識的容器：保留內容，外框用一般 div
  d.data = { hName: 'div' };
  return d;
}

function walk(node: MdParent) {
  node.children = (node.children as RootContent[]).map((child): RootContent => {
    if ('children' in child) walk(child as MdParent);
    if (child.type === 'containerDirective') return transformContainer(child);
    if (child.type === 'leafDirective') {
      return { type: 'paragraph', children: [{ type: 'text', value: directiveSource(child) }], position: child.position };
    }
    if (child.type === 'textDirective') {
      return { type: 'text', value: directiveSource(child), position: child.position } as PhrasingContent;
    }
    return child;
  }) as never;
  // 還原後的 directive 會跟旁邊的文字分成好幾段（例如 :smile: 變成「:smile」「:」），合併回一段
  const merged: RootContent[] = [];
  for (const child of node.children as RootContent[]) {
    const prev = merged[merged.length - 1];
    if (prev?.type === 'text' && child.type === 'text') {
      merged[merged.length - 1] = {
        ...prev,
        value: prev.value + child.value,
        position: prev.position && child.position ? { start: prev.position.start, end: child.position.end } : undefined,
      };
    } else merged.push(child);
  }
  node.children = merged as never;
}

/** 接在 remark-directive 後面 */
export function remarkHackmd() {
  return (tree: MdRoot) => walk(tree);
}

function hastText(n: ElementContent): string {
  if (n.type === 'text') return n.value;
  if ('children' in n) return n.children.map(hastText).join('');
  return '';
}

/** 把單獨一段的 [TOC] 換成目錄，要放在 rehype-slug 後面 */
export function rehypeToc() {
  return (tree: HRoot) => {
    const headings: { level: number; id: string; text: string }[] = [];
    const collect = (nodes: ElementContent[] | HRoot['children']) => {
      for (const n of nodes) {
        if (n.type !== 'element') continue;
        const m = /^h([1-3])$/.exec(n.tagName);
        if (m && n.properties?.id) headings.push({ level: +m[1], id: String(n.properties.id), text: hastText(n) });
        else collect(n.children);
      }
    };
    collect(tree.children);
    if (!headings.length) return;
    const top = Math.min(...headings.map((h) => h.level));

    const replace = (nodes: (ElementContent | HRoot['children'][number])[]) => {
      nodes.forEach((n, i) => {
        if (n.type !== 'element') return;
        if (n.tagName === 'p' && hastText(n).trim().toUpperCase() === '[TOC]') {
          const toc: Element = {
            type: 'element',
            tagName: 'nav',
            properties: { className: ['toc'], dataLine: n.properties?.dataLine },
            children: [
              { type: 'element', tagName: 'p', properties: { className: ['toc-title'] }, children: [{ type: 'text', value: '目錄' }] },
              {
                type: 'element',
                tagName: 'ul',
                properties: {},
                children: headings.map((h) => ({
                  type: 'element',
                  tagName: 'li',
                  properties: { className: [`toc-l${h.level - top}`] },
                  children: [{ type: 'element', tagName: 'a', properties: { href: `#${h.id}` }, children: [{ type: 'text', value: h.text }] }],
                })),
              },
            ],
            position: n.position,
          };
          nodes[i] = toc;
        } else replace(n.children);
      });
    };
    replace(tree.children);
  };
}

/** 後台預覽用：每個最外層區塊標上它在原始碼的起始行號 */
export function rehypeSourceLines() {
  return (tree: HRoot) => {
    for (const n of tree.children) {
      if (n.type === 'element' && n.position) n.properties = { ...n.properties, dataLine: n.position.start.line };
    }
  };
}
