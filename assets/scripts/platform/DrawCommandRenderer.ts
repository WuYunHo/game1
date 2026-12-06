import {
    Color, Graphics, HorizontalTextAlignment, Label, Layers, Node, Sprite, SpriteFrame,
    UITransform, VerticalTextAlignment, Widget,
} from 'cc';
import { W, type DrawCommand } from '../ui/combat/ZombieGatePresentation';

type DrawNode = {
    node: Node;
    uit: UITransform;
    graphics?: Graphics;
    label?: Label;
    sprite?: Sprite;
    fallbackGraphics?: Graphics;
    signature: string;
    poolKey: string;
    lastSibling: number;
    lastX: number;
    lastY: number;
    color: Color;
};

const COLOR_CACHE = new Map<string, Color>();
function parseCachedColor(hex: string): Color {
    let c = COLOR_CACHE.get(hex);
    if (!c) {
        c = new Color(hex);
        COLOR_CACHE.set(hex, c);
    }
    return c;
}

/**
 * Pooled Cocos 2D renderer for stateless DrawCommand lists.
 * Reuses Node/Graphics/Label/Sprite instances, isolates sibling order in its own container,
 * enables CHAR-mode glyph caching for Labels, and skips redraws when content signatures match.
 */
export class DrawCommandRenderer {
    private readonly layerRoot: Node;
    private drawNodes = new Map<string, DrawNode>();
    private nodePools = new Map<string, DrawNode[]>();
    private liveSet = new Set<string>();
    private prevIds: string[] = [];
    private currIds: string[] = [];

    constructor(root: Node) {
        this.layerRoot = new Node('DrawCommandLayer');
        this.layerRoot.layer = Layers.Enum.UI_2D;
        this.layerRoot.addComponent(UITransform).setContentSize(W, 1280);
        const widget = this.layerRoot.addComponent(Widget);
        widget.isAlignTop = true;
        widget.isAlignBottom = true;
        widget.isAlignLeft = true;
        widget.isAlignRight = true;
        widget.top = 0;
        widget.bottom = 0;
        widget.left = 0;
        widget.right = 0;
        root.insertChild(this.layerRoot, 0);
    }

    render(commands: DrawCommand[], playHeight: number, frames: Partial<Record<string, SpriteFrame>>) {
        this.liveSet.clear();
        this.currIds.length = 0;
        const cx = W * 0.5;
        const cy = playHeight * 0.5;
        let index = 0;

        for (let idx = 0; idx < commands.length; idx++) {
            const c = commands[idx];
            this.liveSet.add(c.id);
            this.currIds.push(c.id);
            let item = this.drawNodes.get(c.id);
            if (!item) {
                item = this.acquireDrawNode(c);
                item.node.name = c.id;
                this.drawNodes.set(c.id, item);
            }
            if (!item.node.active) item.node.active = true;
            if (item.lastSibling !== index) {
                item.lastSibling = index;
                item.node.setSiblingIndex(index);
            }
            index++;

            const x = c.x ?? cx;
            const y = c.y ?? cy;
            const w = c.w ?? 1;
            const h = c.h ?? 1;
            const scrollY = c.scrollY ?? 0;
            const px = c.kind === 'line' ? 0 : x - cx;
            const py = c.kind === 'line' ? 0 : cy - y - scrollY;
            if (item.lastX !== px || item.lastY !== py) {
                item.lastX = px;
                item.lastY = py;
                item.node.setPosition(px, py, 0);
            }

            const signature = this.contentSignature(c, frames);
            if (signature === item.signature) continue;
            item.signature = signature;
            item.uit.setContentSize(Math.max(w, 1), Math.max(h, 1));
            const alpha = c.alpha == null ? 255 : Math.round(Math.max(0, Math.min(1, c.alpha)) * 255);

            if (item.label) {
                const l = item.label;
                const size = c.size ?? 24;
                if (l.fontSize !== size) {
                    l.fontSize = size;
                    l.lineHeight = Math.round(size * 1.3);
                }
                const bold = c.bold ?? true;
                if (l.isBold !== bold) l.isBold = bold;
                const align = c.align ?? 'center';
                const hAlign = align === 'left'
                    ? HorizontalTextAlignment.LEFT
                    : align === 'right'
                        ? HorizontalTextAlignment.RIGHT
                        : HorizontalTextAlignment.CENTER;
                if (l.horizontalAlign !== hAlign) l.horizontalAlign = hAlign;
                const anchorX = align === 'left' ? 0 : align === 'right' ? 1 : 0.5;
                if (item.uit.anchorX !== anchorX) item.uit.setAnchorPoint(anchorX, 0.5);
                const baseCol = parseCachedColor(c.fill ?? '#153d59');
                item.color.set(baseCol.r, baseCol.g, baseCol.b, alpha);
                l.color = item.color;
                const text = c.text ?? '';
                if (l.string !== text) l.string = text;
            } else if (item.sprite) {
                item.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
                const frame = (c.asset ? frames[c.asset] : null) ?? null;
                item.sprite.spriteFrame = frame;
                item.color.set(255, 255, 255, alpha);
                item.sprite.color = item.color;
                if (!frame) {
                    let g = item.fallbackGraphics;
                    if (!g) {
                        g = item.node.getComponent(Graphics) ?? item.node.addComponent(Graphics);
                        item.fallbackGraphics = g;
                    }
                    g.clear();
                    if (c.asset === 'banner') {
                        g.fillColor = new Color(36, 48, 56, alpha);
                        g.rect(-w * 0.5, -h * 0.5, w, h);
                        g.fill();
                    } else {
                        const body = c.asset === 'squirrel'
                            ? new Color(196, 165, 116, alpha)
                            : new Color(74, 163, 255, alpha);
                        g.fillColor = body;
                        g.ellipse(0, 0, w * 0.42, h * 0.42);
                        g.fill();
                        g.fillColor = new Color(255, 255, 255, alpha);
                        g.ellipse(-w * 0.12, h * 0.08, w * 0.08, h * 0.08);
                        g.ellipse(w * 0.12, h * 0.08, w * 0.08, h * 0.08);
                        g.fill();
                    }
                } else if (item.fallbackGraphics) {
                    item.fallbackGraphics.clear();
                }
            } else if (item.graphics) {
                const g = item.graphics;
                g.clear();
                if (c.kind === 'graphicsBatch') {
                    this.drawGraphicsBatch(g, c.graphicsCommands ?? [], playHeight);
                } else if (c.kind === 'line') {
                    const baseStroke = parseCachedColor(c.stroke ?? '#ffe566');
                    item.color.set(baseStroke.r, baseStroke.g, baseStroke.b, alpha);
                    g.strokeColor = item.color;
                    g.lineWidth = c.line ?? 3;
                    g.moveTo((c.x ?? 0) - cx, cy - (c.y ?? 0));
                    g.lineTo((c.x2 ?? 0) - cx, cy - (c.y2 ?? 0));
                    g.stroke();
                } else {
                    const baseFill = parseCachedColor(c.fill ?? '#ffffff');
                    item.color.set(baseFill.r, baseFill.g, baseFill.b, alpha);
                    g.fillColor = item.color;
                    if (c.stroke) {
                        g.strokeColor = parseCachedColor(c.stroke);
                        g.lineWidth = c.line ?? 1;
                    }
                    if (c.kind === 'ellipse') g.ellipse(0, 0, w * 0.5, h * 0.5);
                    else if ((c.radius ?? 0) > 0) g.roundRect(-w * 0.5, -h * 0.5, w, h, Math.min(c.radius!, w * 0.5, h * 0.5));
                    else g.rect(-w * 0.5, -h * 0.5, w, h);
                    g.fill();
                    if (c.stroke) g.stroke();
                }
            }
        }

        for (let i = 0; i < this.prevIds.length; i++) {
            const id = this.prevIds[i];
            if (this.liveSet.has(id)) continue;
            const item = this.drawNodes.get(id);
            if (!item) continue;
            this.releaseDrawNode(item);
            this.drawNodes.delete(id);
        }
        const swap = this.prevIds;
        this.prevIds = this.currIds;
        this.currIds = swap;
    }

    private drawGraphicsBatch(g: Graphics, commands: DrawCommand[], playHeight: number) {
        const cx = W * 0.5;
        const cy = playHeight * 0.5;
        let i = 0;
        while (i < commands.length) {
            const fill = commands[i].fill ?? '#ffffff';
            g.fillColor = parseCachedColor(fill);
            const start = i;
            while (i < commands.length && (commands[i].fill ?? '#ffffff') === fill) {
                const c = commands[i];
                const x = c.x ?? cx;
                const y = c.y ?? cy;
                const w = c.w ?? 1;
                const h = c.h ?? 1;
                const rad = c.radius ?? 0;
                if (c.kind === 'ellipse') g.ellipse(x - cx, cy - y, w * 0.5, h * 0.5);
                else if (rad > 0) g.roundRect(x - cx - w * 0.5, cy - y - h * 0.5, w, h, Math.min(rad, w * 0.5, h * 0.5));
                else g.rect(x - cx - w * 0.5, cy - y - h * 0.5, w, h);
                i++;
            }
            g.fill();
            for (let j = start; j < i; j++) {
                const c = commands[j];
                if (!c.stroke) continue;
                const x = c.x ?? cx;
                const y = c.y ?? cy;
                const w = c.w ?? 1;
                const h = c.h ?? 1;
                g.strokeColor = parseCachedColor(c.stroke);
                g.lineWidth = c.line ?? 1;
                const rad = c.radius ?? 0;
                if (rad > 0) g.roundRect(x - cx - w * 0.5, cy - y - h * 0.5, w, h, Math.min(rad, w * 0.5, h * 0.5));
                else g.rect(x - cx - w * 0.5, cy - y - h * 0.5, w, h);
                g.stroke();
            }
        }
    }

    private poolKey(c: DrawCommand): string {
        if (c.kind === 'image') return `image:${c.asset ?? ''}`;
        if (c.kind === 'text') return 'text';
        if (c.kind === 'line') return 'line';
        return 'graphics';
    }

    private acquireDrawNode(c: DrawCommand): DrawNode {
        const poolKey = this.poolKey(c);
        const pool = this.nodePools.get(poolKey);
        const pooled = pool?.pop();
        if (pooled) return pooled;
        const node = new Node(c.id);
        node.layer = Layers.Enum.UI_2D;
        const uit = node.addComponent(UITransform);
        this.layerRoot.addChild(node);
        const item: DrawNode = {
            node,
            uit,
            signature: '',
            poolKey,
            lastSibling: -1,
            lastX: Number.NaN,
            lastY: Number.NaN,
            color: new Color(255, 255, 255, 255),
        };
        if (c.kind === 'text') {
            const l = node.addComponent(Label);
            // UI text contains many unique CJK characters across multiple font sizes;
            // CacheMode.CHAR overflows Cocos's shared LetterAtlas and causes later pages
            // (such as the settlement screen) to render missing/blank characters.
            l.cacheMode = Label.CacheMode.NONE;
            l.horizontalAlign = HorizontalTextAlignment.CENTER;
            l.verticalAlign = VerticalTextAlignment.CENTER;
            l.overflow = Label.Overflow.NONE;
            l.enableWrapText = false;
            l.fontFamily = 'Arial Black, Impact, Microsoft YaHei, sans-serif';
            item.label = l;
        } else if (c.kind === 'image') {
            item.sprite = node.addComponent(Sprite);
        } else {
            item.graphics = node.addComponent(Graphics);
        }
        return item;
    }

    private releaseDrawNode(item: DrawNode) {
        item.node.active = false;
        item.signature = '';
        item.lastSibling = -1;
        item.lastX = Number.NaN;
        item.lastY = Number.NaN;
        if (item.uit.anchorX !== 0.5) item.uit.setAnchorPoint(0.5, 0.5);
        let pool = this.nodePools.get(item.poolKey);
        if (!pool) {
            pool = [];
            this.nodePools.set(item.poolKey, pool);
        }
        pool.push(item);
    }

    private contentSignature(c: DrawCommand, frames: Partial<Record<string, SpriteFrame>>): string {
        if (c.kind === 'graphicsBatch') {
            const batched = c.graphicsCommands ?? [];
            if (c.id === 'floor') return `floor|${c.floorSnap ?? ''}|${batched.length}`;
            if (c.id === 'introBurst') {
                const a = batched[0];
                const b = batched[batched.length - 1];
                return `burst|${batched.length}|${a?.x}|${a?.y}|${b?.x}|${b?.y}`;
            }
            return `gb|${c.id}|${c.fill ?? ''}|${batched.length}|${batched[0]?.x}|${batched[0]?.y}|${batched[0]?.fill}|${batched[batched.length - 1]?.fill}`;
        }
        if (c.kind === 'line') {
            return `line|${c.x}|${c.y}|${c.x2}|${c.y2}|${c.stroke}|${c.line}|${c.alpha ?? 1}`;
        }
        if (c.kind === 'text') {
            return `t|${c.w ?? 1}|${c.h ?? 1}|${c.fill ?? ''}|${c.text ?? ''}|${c.size ?? 24}|${c.bold ?? true}|${c.alpha ?? 1}|${c.align ?? 'center'}`;
        }
        if (c.kind === 'image') {
            const ready = c.asset && frames[c.asset] ? 1 : 0;
            return `i|${c.w ?? 1}|${c.h ?? 1}|${c.asset ?? ''}|${c.alpha ?? 1}|${ready}`;
        }
        return `${c.kind}|${c.w ?? 1}|${c.h ?? 1}|${c.radius ?? 0}|${c.fill ?? ''}|${c.stroke ?? ''}|${c.line ?? 1}|${c.alpha ?? 1}`;
    }
}
