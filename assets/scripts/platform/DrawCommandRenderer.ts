import {
    Color, Graphics, HorizontalTextAlignment, Label, Layers, Node, Sprite, SpriteFrame,
    UITransform, VerticalTextAlignment,
} from 'cc';
import { W, type DrawCommand } from '../ui/combat/ZombieGatePresentation';

type DrawNode = {
    node: Node;
    graphics?: Graphics;
    label?: Label;
    sprite?: Sprite;
    signature: string;
    poolKey: string;
    lastSibling: number;
};

/**
 * Pooled Cocos 2D renderer for stateless DrawCommand lists.
 * Reuses Node/Graphics/Label/Sprite instances and skips redraws when content signatures match.
 */
export class DrawCommandRenderer {
    private drawNodes = new Map<string, DrawNode>();
    private nodePools = new Map<string, DrawNode[]>();

    constructor(private readonly root: Node) {}

    render(commands: DrawCommand[], playHeight: number, frames: Partial<Record<string, SpriteFrame>>) {
        const live = new Set<string>();
        let index = 0;
        for (const c of commands) {
            live.add(c.id);
            let item = this.drawNodes.get(c.id);
            if (!item) {
                item = this.acquireDrawNode(c);
                item.node.name = c.id;
                this.drawNodes.set(c.id, item);
            }
            item.node.active = true;
            if (item.lastSibling !== index) {
                item.lastSibling = index;
                item.node.setSiblingIndex(index);
            }
            index++;

            const cx = W / 2;
            const cy = playHeight / 2;
            const x = c.x ?? cx, y = c.y ?? cy;
            const w = c.w ?? 1, h = c.h ?? 1;
            const scrollY = c.scrollY ?? 0;
            if (c.kind === 'line') item.node.setPosition(0, 0, 0);
            else item.node.setPosition(x - cx, cy - y - scrollY, 0);

            const signature = this.contentSignature(c, frames);
            if (signature === item.signature) continue;
            item.signature = signature;
            item.node.getComponent(UITransform)!.setContentSize(Math.max(w, 1), Math.max(h, 1));
            const alpha = c.alpha == null ? 255 : Math.round(Math.max(0, Math.min(1, c.alpha)) * 255);
            if (item.label) {
                const l = item.label;
                l.string = c.text ?? '';
                l.fontSize = c.size ?? 24;
                l.lineHeight = (c.size ?? 24) * 1.3;
                const color = new Color(c.fill ?? '#153d59');
                color.a = alpha;
                l.color = color;
                l.isBold = c.bold ?? true;
                l.horizontalAlign = HorizontalTextAlignment.CENTER;
                l.verticalAlign = VerticalTextAlignment.CENTER;
                l.overflow = Label.Overflow.NONE;
                l.enableWrapText = false;
                l.fontFamily = 'Arial Black, Impact, Microsoft YaHei, sans-serif';
            } else if (item.sprite) {
                item.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
                const frame = (c.asset ? frames[c.asset] : null) ?? null;
                item.sprite.spriteFrame = frame;
                item.sprite.color = new Color(255, 255, 255, alpha);
                let g = item.node.getComponent(Graphics);
                if (!frame) {
                    if (!g) g = item.node.addComponent(Graphics);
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
                } else if (g) {
                    g.clear();
                }
            } else if (item.graphics) {
                const g = item.graphics;
                g.clear();
                if (c.kind === 'graphicsBatch') {
                    this.drawGraphicsBatch(g, c.graphicsCommands ?? [], playHeight);
                } else if (c.kind === 'line') {
                    const stroke = new Color(c.stroke ?? '#ffe566');
                    stroke.a = alpha;
                    g.strokeColor = stroke;
                    g.lineWidth = c.line ?? 3;
                    g.moveTo((c.x ?? 0) - cx, cy - (c.y ?? 0));
                    g.lineTo((c.x2 ?? 0) - cx, cy - (c.y2 ?? 0));
                    g.stroke();
                } else {
                    const fill = new Color(c.fill ?? '#ffffff');
                    fill.a = alpha;
                    g.fillColor = fill;
                    g.strokeColor = new Color(c.stroke ?? '#153d59');
                    g.lineWidth = c.line ?? 1;
                    if (c.kind === 'ellipse') g.ellipse(0, 0, w / 2, h / 2);
                    else g.rect(-w / 2, -h / 2, w, h);
                    g.fill();
                    if (c.stroke) g.stroke();
                }
            }
        }
        for (const [id, item] of this.drawNodes) {
            if (live.has(id)) continue;
            this.releaseDrawNode(item);
            this.drawNodes.delete(id);
        }
    }

    private drawGraphicsBatch(g: Graphics, commands: DrawCommand[], playHeight: number) {
        const cx = W / 2;
        const cy = playHeight / 2;
        let i = 0;
        while (i < commands.length) {
            const fill = commands[i].fill ?? '#ffffff';
            g.fillColor = new Color(fill);
            const start = i;
            while (i < commands.length && (commands[i].fill ?? '#ffffff') === fill) {
                const c = commands[i];
                const x = c.x ?? cx, y = c.y ?? cy;
                const w = c.w ?? 1, h = c.h ?? 1;
                const rad = c.radius ?? 0;
                if (c.kind === 'ellipse') g.ellipse(x - cx, cy - y, w / 2, h / 2);
                else if (rad > 0) g.roundRect(x - cx - w / 2, cy - y - h / 2, w, h, Math.min(rad, w / 2, h / 2));
                else g.rect(x - cx - w / 2, cy - y - h / 2, w, h);
                i++;
            }
            g.fill();
            for (let j = start; j < i; j++) {
                const c = commands[j];
                if (!c.stroke) continue;
                const x = c.x ?? cx, y = c.y ?? cy;
                const w = c.w ?? 1, h = c.h ?? 1;
                g.strokeColor = new Color(c.stroke);
                g.lineWidth = c.line ?? 1;
                const rad = c.radius ?? 0;
                if (rad > 0) g.roundRect(x - cx - w / 2, cy - y - h / 2, w, h, Math.min(rad, w / 2, h / 2));
                else g.rect(x - cx - w / 2, cy - y - h / 2, w, h);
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
        node.addComponent(UITransform);
        this.root.addChild(node);
        const item: DrawNode = { node, signature: '', poolKey, lastSibling: -1 };
        if (c.kind === 'text') item.label = node.addComponent(Label);
        else if (c.kind === 'image') item.sprite = node.addComponent(Sprite);
        else item.graphics = node.addComponent(Graphics);
        return item;
    }

    private releaseDrawNode(item: DrawNode) {
        item.node.active = false;
        item.signature = '';
        item.lastSibling = -1;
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
            if (c.id === 'floor') return ['floor', c.floorSnap ?? '', batched.length].join('|');
            if (c.id === 'introBurst') {
                const a = batched[0];
                const b = batched[batched.length - 1];
                return ['burst', batched.length, a?.x, a?.y, b?.x, b?.y].join('|');
            }
            return ['gb', c.id, c.fill ?? '', batched.length, batched[0]?.x, batched[0]?.y, batched[0]?.fill, batched[batched.length - 1]?.fill].join('|');
        }
        if (c.kind === 'line') {
            return ['line', c.x, c.y, c.x2, c.y2, c.stroke, c.line, c.alpha ?? 1].join('|');
        }
        return [
            c.kind, c.w ?? 1, c.h ?? 1, c.radius ?? 0,
            c.fill ?? '', c.stroke ?? '', c.line ?? 1, c.text ?? '', c.size ?? 24,
            c.bold ?? true, c.asset ?? '', c.alpha ?? 1,
            c.kind === 'image' ? Boolean(c.asset && frames[c.asset]) : '',
        ].join('|');
    }
}
