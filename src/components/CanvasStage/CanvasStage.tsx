import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  ClipboardPaste,
  Clock,
  Columns2,
  Copy,
  Crop,
  Crosshair,
  Download,
  Film,
  GalleryHorizontalEnd,
  Group,
  Hash,
  Keyboard,
  Lock,
  Magnet,
  Maximize2,
  MousePointer2,
  Music,
  Paintbrush,
  PaintBucket,
  Pencil,
  Pipette,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Signature,
  Smartphone,
  Square,
  Trash2,
  Ungroup,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getGridCellRects,
  renderStoryCanvas,
  sampleStoryPixelHex,
} from '../../canvasEngine/renderer';
import { hasCustomFraming } from '../../canvasEngine/imageFraming';
import { assetStore } from '../../storage/indexedDB';
import { LayerAlignMode, useStudio } from '../../store/useStudioStore';
import {
  BrandKit,
  BrushLayer,
  CANVAS_FORMATS,
  CanvasFormatId,
  CanvasFormatSpec,
  ReelsCaptionCue,
  ReelsCaptionStyle,
  SnapGuides,
  StoryDoc,
  StoryTransitionType,
  StudioLayer,
  ToolMode,
} from '../../types/studio';

interface PanoramaSlideCanvasProps {
  story: StoryDoc;
  brand: BrandKit;
  canvasFormat: CanvasFormatId;
  canvasFormatSpec: CanvasFormatSpec;
  assetRevision: number;
}

const PanoramaSlideCanvas: React.FC<PanoramaSlideCanvasProps> = ({
  story,
  brand,
  canvasFormat,
  canvasFormatSpec,
  assetRevision,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const scale = 360 / canvasFormatSpec.width;
    c.width = 360;
    c.height = Math.round(canvasFormatSpec.height * scale);
    ctx.save();
    ctx.scale(scale, scale);
    renderStoryCanvas(ctx, story, {
      isExport: true,
      brand,
      canvasFormat,
    });
    ctx.restore();
  }, [story, brand, canvasFormat, canvasFormatSpec, assetRevision]);

  return <canvas ref={ref} className="w-full h-full block object-cover" />;
};

const EMPTY_GUIDES: SnapGuides = {
  vCenter: false,
  hCenter: false,
  safeLeft: false,
  safeRight: false,
  safeTop: false,
  safeBottom: false,
  label: '',
};

interface PointerCoord {
  x: number;
  y: number;
}

export const CanvasStage: React.FC = () => {
  const {
    stories,
    currentStory,
    currentStoryId,
    selectStory,
    addStory,
    selectedLayerId,
    selectedLayerIds,
    selectedLayer,
    selectLayer,
    groupSelectedLayers,
    ungroupSelectedLayers,
    moveLayersPositions,
    activeGridCellIdx,
    setActiveGridCellIdx,
    toolMode,
    setToolMode,
    showSafeZone,
    setShowSafeZone,
    bypassFilters,
    setStoryPreviewOpen,
    panoramaMode,
    setPanoramaMode,
    applyCarouselAutoBadges,
    exportCarouselStripPng,
    zoom,
    setZoom,
    brand,
    brush,
    assetRevision,
    updateCurrentStory,
    updateLayer,
    addBrushLayer,
    duplicateLayer,
    cloneLayerForAltDrag,
    alignLayer,
    moveLayerIndex,
    deleteLayer,
    commitHistory,
    setQuickEditLayerId,
    setMagicCutoutLayerId,
    replaceImageLayerPhoto,
    applySampledColor,
    setActiveTab,
    exportIsolatedLayerPng,
    showToast,
    isPlayingAnim,
    animPlayNonce,
    animTotalDuration,
    hasAnimatedText,
    timelineOpen,
    setTimelineOpen,
    scrubTimeSec,
    setScrubTimeSec,
    isExportingVideo,
    videoExportProgress,
    videoExportLabel,
    playAnimations,
    stopAnimations,
    exportStoryVideo,
    canvasFormat,
    canvasFormatSpec,
    changeCanvasFormat,
    projectAudio,
    uploadProjectAudio,
    updateProjectAudio,
    removeProjectAudio,
    copiedLayerStyle,
    copyLayerStyle,
    pasteLayerStyle,
    updateReelsCaptions,
  } = useStudio();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const activeBrushRef = useRef<BrushLayer | null>(null);
  const brushCursorRef = useRef<{ lastPt: PointerCoord | null; dist: number; charIdx: number }>({
    lastPt: null,
    dist: 0,
    charIdx: 0,
  });

  const [guides, setGuides] = useState<SnapGuides>(EMPTY_GUIDES);
  const guidesRef = useRef<SnapGuides>(EMPTY_GUIDES);
  const [animProgress, setAnimProgress] = useState(0);
  const [showAlignTray, setShowAlignTray] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [timelineTab, setTimelineTab] = useState<'layers' | 'captions'>('layers');
  const [quickScriptText, setQuickScriptText] = useState('');

  // Pointer & Multitouch state
  const activePointersRef = useRef<Map<number, PointerCoord>>(new Map());
  const pinchInitRef = useRef<{
    dist: number;
    angle: number;
    origScale: number;
    origRot: number;
    layerId: string;
  } | null>(null);

  const actionRef = useRef<{
    type: 'drag' | 'resize' | 'rotate' | 'brush' | null;
    startPt: PointerCoord;
    origLayer: StudioLayer | null;
    origPeers: Array<{ id: string; x: number; y: number }>;
  }>({ type: null, startPt: { x: 0, y: 0 }, origLayer: null, origPeers: [] });

  const lastTapRef = useRef<{ time: number; layerId: string | null }>({ time: 0, layerId: null });

  const drawNow = (animTimeSec: number | null = null) => {
    const canvas = canvasRef.current;
    if (!canvas || !currentStory) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderStoryCanvas(ctx, currentStory, {
      isExport: false,
      selectedLayerId: animTimeSec !== null ? null : toolMode === 'select' ? selectedLayerId : null,
      selectedLayerIds: animTimeSec !== null ? [] : toolMode === 'select' ? selectedLayerIds : [],
      activeGridCellIdx,
      showSafeZone,
      guides: animTimeSec !== null ? EMPTY_GUIDES : guidesRef.current,
      activeBrushLayer: activeBrushRef.current,
      brand,
      animTimeSec,
      bypassFilters,
      canvasFormat,
    });
  };

  useEffect(() => {
    if (!isPlayingAnim) {
      drawNow(scrubTimeSec);
    }
  });

  // Also re-render on asset hydration revision
  useEffect(() => {
    if (!isPlayingAnim) {
      drawNow(scrubTimeSec);
    }
  }, [assetRevision, isPlayingAnim, scrubTimeSec, canvasFormat]);

  // 60fps Reels / Stories Animation Preview Loop
  useEffect(() => {
    if (!isPlayingAnim) {
      setAnimProgress(0);
      return;
    }
    let rafId = 0;
    const startPerf = performance.now();
    const total = Math.max(2.0, animTotalDuration);

    const tick = (now: number) => {
      const elapsedSec = ((now - startPerf) / 1000) % total;
      setAnimProgress(elapsedSec);
      drawNow(elapsedSec);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingAnim, animPlayNonce, animTotalDuration, currentStory, brand, showSafeZone, bypassFilters, canvasFormat]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): PointerCoord => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvasFormatSpec.width) / rect.width,
      y: ((e.clientY - rect.top) * canvasFormatSpec.height) / rect.height,
    };
  };

  const toLocal = (pt: PointerCoord, layer: StudioLayer): PointerCoord => {
    const dx = pt.x - layer.x;
    const dy = pt.y - layer.y;
    const rad = -((layer.rotation || 0) * Math.PI) / 180;
    return {
      x: dx * Math.cos(rad) - dy * Math.sin(rad),
      y: dx * Math.sin(rad) + dy * Math.cos(rad),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (isPlayingAnim) stopAnimations();
    const canvas = canvasRef.current;
    if (!canvas || !currentStory) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    activePointersRef.current.set(e.pointerId, pt);

    // 2-Finger Pinch-to-Zoom & Rotation on selected layer
    if (activePointersRef.current.size === 2 && toolMode === 'select' && selectedLayer && !selectedLayer.locked && selectedLayer.type !== 'brush') {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(20, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      pinchInitRef.current = {
        dist,
        angle,
        origScale: selectedLayer.scale,
        origRot: selectedLayer.rotation,
        layerId: selectedLayer.id,
      };
      actionRef.current.type = null;
      return;
    }

    // Eyedropper mode
    if (toolMode === 'eyedropper') {
      const hex = sampleStoryPixelHex(currentStory, brand, pt.x, pt.y, canvasFormat);
      applySampledColor(hex);
      return;
    }

    // Brush draw or curved text brush mode
    if (toolMode === 'brush-draw' || toolMode === 'brush-text') {
      actionRef.current = { type: 'brush', startPt: pt, origLayer: null, origPeers: [] };
      activeBrushRef.current = {
        id: `br_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        type: 'brush',
        name: toolMode === 'brush-text' ? 'Texto Curvo' : 'Traço Pincel',
        x: 0,
        y: 0,
        w: canvasFormatSpec.width,
        h: canvasFormatSpec.height,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        mode: toolMode,
        style: brush.style,
        color: brush.color,
        size: brush.size,
        points: [pt],
        glyphs: [],
      };
      brushCursorRef.current = { lastPt: pt, dist: 0, charIdx: 0 };
      drawNow();
      return;
    }

    // 1. Check handles of currently selected layer first
    if (selectedLayer && selectedLayer.visible && !selectedLayer.locked && selectedLayer.type !== 'brush') {
      const loc = toLocal(pt, selectedLayer);
      const sc = (selectedLayer.scale ?? 100) / 100;
      const hw = (selectedLayer.w * sc) / 2;
      const hh = (selectedLayer.h * sc) / 2;

      // Top rotation handle
      if (Math.hypot(loc.x, loc.y - (-hh - 62)) < 42) {
        actionRef.current = { type: 'rotate', startPt: pt, origLayer: { ...selectedLayer }, origPeers: [] };
        return;
      }

      // 4 Corner proportional resize handles
      const corners: Array<[number, number]> = [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh],
      ];
      if (corners.some(([cx, cy]) => Math.hypot(loc.x - cx, loc.y - cy) < 42)) {
        actionRef.current = { type: 'resize', startPt: pt, origLayer: { ...selectedLayer }, origPeers: [] };
        return;
      }
    }

    // 2. Hit-test layers top-to-bottom
    let hit: StudioLayer | null = null;
    for (let i = currentStory.layers.length - 1; i >= 0; i--) {
      const l = currentStory.layers[i];
      if (!l.visible || l.type === 'brush') continue;
      const loc = toLocal(pt, l);
      const sc = (l.scale ?? 100) / 100;
      if (Math.abs(loc.x) <= (l.w * sc) / 2 + 18 && Math.abs(loc.y) <= (l.h * sc) / 2 + 18) {
        hit = l;
        break;
      }
    }

    if (hit) {
      const isAdditive = e.shiftKey;
      const alreadySelectedInMulti = !isAdditive && selectedLayerIds.includes(hit.id) && selectedLayerIds.length > 1;
      if (!alreadySelectedInMulti) {
        selectLayer(hit.id, { additive: isAdditive });
      }

      // If hitting a Grid layer, detect which cell was clicked
      if (hit.type === 'grid') {
        const loc = toLocal(pt, hit);
        const sc = (hit.scale ?? 100) / 100;
        const unscaledX = loc.x / sc;
        const unscaledY = loc.y / sc;
        const rects = getGridCellRects(hit.gridPreset, hit.w, hit.h, hit.gap);
        const found = rects.find(
          (r) =>
            unscaledX >= r.x &&
            unscaledX <= r.x + r.w &&
            unscaledY >= r.y &&
            unscaledY <= r.y + r.h
        );
        if (found) setActiveGridCellIdx(found.index);
      } else {
        setActiveGridCellIdx(null);
      }

      // Double-tap / double-click detection -> Quick Edit
      const now = Date.now();
      if (!isAdditive && lastTapRef.current.layerId === hit.id && now - lastTapRef.current.time < 340) {
        lastTapRef.current = { time: 0, layerId: null };
        if (
          hit.type === 'sticker' ||
          hit.type === 'widget' ||
          hit.type === 'shape' ||
          hit.type === 'before-after' ||
          hit.type === 'image' ||
          hit.type === 'grid'
        ) {
          setQuickEditLayerId(hit.id);
          return;
        }
      } else {
        lastTapRef.current = { time: now, layerId: hit.id };
      }

      if (!hit.locked && !isAdditive) {
        if (e.altKey) {
          const cloned = cloneLayerForAltDrag(hit.id);
          if (cloned) {
            actionRef.current = {
              type: 'drag',
              startPt: pt,
              origLayer: { ...cloned },
              origPeers: [{ id: cloned.id, x: cloned.x, y: cloned.y }],
            };
            showToast('Cópia criada (Alt + Arrastar)');
          }
        } else {
          // Gather all layers that should move together (group members or active multi-selection)
          let dragIds: string[] = [hit.id];
          if (alreadySelectedInMulti) {
            dragIds = [...selectedLayerIds];
          } else if (hit.groupId) {
            dragIds = currentStory.layers.filter((l) => l.groupId === hit!.groupId).map((l) => l.id);
          }
          const origPeers = currentStory.layers
            .filter((l) => dragIds.includes(l.id) && !l.locked && l.type !== 'brush')
            .map((l) => ({ id: l.id, x: l.x, y: l.y }));
          actionRef.current = { type: 'drag', startPt: pt, origLayer: { ...hit }, origPeers };
        }
      }
    } else if (!e.shiftKey) {
      selectLayer(null);
      setActiveGridCellIdx(null);
      setShowAlignTray(false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, pt);
    }

    // Handle 2-finger pinch & rotate
    if (activePointersRef.current.size === 2 && pinchInitRef.current) {
      e.preventDefault();
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(20, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      const init = pinchInitRef.current;
      const nextScale = Math.round(Math.min(250, Math.max(20, init.origScale * (dist / init.dist))));
      let nextRot = Math.round(init.origRot + (angle - init.angle));
      nextRot = ((nextRot + 540) % 360) - 180;
      updateLayer(init.layerId, (l) => ({ ...l, scale: nextScale, rotation: nextRot }));
      return;
    }

    const act = actionRef.current;
    if (!act.type) return;
    e.preventDefault();

    if (act.type === 'brush' && activeBrushRef.current) {
      const bLayer = activeBrushRef.current;
      if (bLayer.mode === 'brush-draw') {
        bLayer.points.push(pt);
      } else {
        const cur = brushCursorRef.current;
        if (cur.lastPt) {
          const dx = pt.x - cur.lastPt.x;
          const dy = pt.y - cur.lastPt.y;
          const seg = Math.hypot(dx, dy);
          if (seg >= 2) {
            const phrase = `${brush.text || 'STORYLAB'}${brush.separator ?? ' • '}`;
            const ctx = canvasRef.current?.getContext('2d');
            if (ctx) ctx.font = `700 ${bLayer.size}px "Montserrat", sans-serif`;
            const angle = Math.atan2(dy, dx);
            let rem = seg;
            let cx = cur.lastPt.x;
            let cy = cur.lastPt.y;
            const ux = dx / seg;
            const uy = dy / seg;
            while (rem > 0) {
              const ch = phrase[cur.charIdx % phrase.length];
              const step = Math.max(14, (ctx ? ctx.measureText(ch).width : bLayer.size * 0.65) + 6);
              if (cur.dist + rem >= step) {
                const adv = step - cur.dist;
                cx += ux * adv;
                cy += uy * adv;
                rem -= adv;
                cur.dist = 0;
                if (ch !== ' ') bLayer.glyphs.push({ ch, x: cx, y: cy, a: angle });
                cur.charIdx++;
              } else {
                cur.dist += rem;
                rem = 0;
              }
            }
            cur.lastPt = pt;
          }
        }
      }
      drawNow();
      return;
    }

    const orig = act.origLayer;
    if (!orig) return;

    if (act.type === 'drag') {
      let nx = orig.x + (pt.x - act.startPt.x);
      let ny = orig.y + (pt.y - act.startPt.y);
      const sc = (orig.scale ?? 100) / 100;
      const hw = (orig.w * sc) / 2;
      const hh = (orig.h * sc) / 2;

      const cw = canvasFormatSpec.width;
      const ch = canvasFormatSpec.height;
      const sSide = canvasFormatSpec.safeSide;
      const sTop = canvasFormatSpec.safeTop;
      const sBotY = ch - canvasFormatSpec.safeBottom;

      const snap: SnapGuides = { ...EMPTY_GUIDES };
      const labels: string[] = [];

      if (Math.abs(nx - cw / 2) < 22) {
        nx = cw / 2;
        snap.vCenter = true;
        labels.push(`${cw / 2}px Centro H`);
      } else if (Math.abs(nx - hw - sSide) < 18) {
        nx = sSide + hw;
        snap.safeLeft = true;
        labels.push('Margem Esq.');
      } else if (Math.abs(nx + hw - (cw - sSide)) < 18) {
        nx = cw - sSide - hw;
        snap.safeRight = true;
        labels.push('Margem Dir.');
      }

      if (Math.abs(ny - ch / 2) < 22) {
        ny = ch / 2;
        snap.hCenter = true;
        labels.push(`${ch / 2}px Centro V`);
      } else if (Math.abs(ny - hh - sTop) < 18) {
        ny = sTop + hh;
        snap.safeTop = true;
        labels.push('Zona Segura Topo');
      } else if (Math.abs(ny + hh - sBotY) < 18) {
        ny = sBotY - hh;
        snap.safeBottom = true;
        labels.push('Zona Segura Base');
      }

      snap.label = labels.join(' · ');
      guidesRef.current = snap;
      setGuides(snap);
      const finalX = Math.round(nx);
      const finalY = Math.round(ny);
      const dx = finalX - orig.x;
      const dy = finalY - orig.y;
      if (act.origPeers.length > 1) {
        moveLayersPositions(act.origPeers.map((p) => ({ id: p.id, x: p.x + dx, y: p.y + dy })));
      } else {
        updateLayer(orig.id, (l) => ({ ...l, x: finalX, y: finalY }));
      }
    } else if (act.type === 'resize') {
      const d0 = Math.max(20, Math.hypot(act.startPt.x - orig.x, act.startPt.y - orig.y));
      const d1 = Math.max(20, Math.hypot(pt.x - orig.x, pt.y - orig.y));
      const nextScale = Math.round(Math.min(250, Math.max(20, (orig.scale ?? 100) * (d1 / d0))));
      updateLayer(orig.id, (l) => ({ ...l, scale: nextScale }));
    } else if (act.type === 'rotate') {
      let ang = (Math.atan2(pt.y - orig.y, pt.x - orig.x) * 180) / Math.PI + 90;
      ang = ((ang + 540) % 360) - 180;
      // Magnetic snap every 45 degrees
      const snapAngles = [-180, -135, -90, -45, 0, 45, 90, 135, 180];
      for (const sa of snapAngles) {
        if (Math.abs(ang - sa) < 4) {
          ang = sa;
          break;
        }
      }
      updateLayer(orig.id, (l) => ({ ...l, rotation: Math.round(ang) }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);

    if (pinchInitRef.current && activePointersRef.current.size < 2) {
      pinchInitRef.current = null;
      commitHistory();
    }

    const act = actionRef.current;
    if (act.type === 'brush' && activeBrushRef.current) {
      const b = activeBrushRef.current;
      if (b.points.length > 2 || b.glyphs.length > 0) {
        addBrushLayer(b);
      }
      activeBrushRef.current = null;
    } else if (act.type === 'drag' || act.type === 'resize' || act.type === 'rotate') {
      commitHistory();
    }

    actionRef.current = { type: null, startPt: { x: 0, y: 0 }, origLayer: null, origPeers: [] };
    guidesRef.current = EMPTY_GUIDES;
    setGuides(EMPTY_GUIDES);
    drawNow();
  };

  const modes: Array<{ id: ToolMode; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Selecionar', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    { id: 'eyedropper', label: 'Conta-Gotas', icon: <Pipette className="w-3.5 h-3.5" /> },
    { id: 'brush-draw', label: 'Pincel Traço', icon: <Paintbrush className="w-3.5 h-3.5" /> },
    { id: 'brush-text', label: 'Texto Curvo', icon: <Signature className="w-3.5 h-3.5" /> },
  ];

  const cursorClass =
    toolMode === 'select'
      ? 'cursor-default'
      : toolMode === 'eyedropper'
      ? 'cursor-crosshair'
      : 'cursor-crosshair';

  return (
    <section className="flex-1 flex flex-col items-center justify-between gap-2 min-w-0 min-h-0 relative py-1">
      {/* Top Canvas Mode Toolbar */}
      <div className="studio-panel rounded-full px-1.5 py-1 flex items-center gap-1 shadow-xl max-w-full overflow-x-auto shrink-0">
        {modes.map((m) => {
          const active = toolMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setToolMode(m.id)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                active
                  ? 'accent-grad text-white shadow'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {m.icon}
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          );
        })}

        <div className="w-px h-4 bg-white/15 mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={() => setShowSafeZone(!showSafeZone)}
          className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
            showSafeZone
              ? 'bg-[#FF6B8B]/25 text-[#FF6B8B] border border-[#FF6B8B]/50'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
          title="Alternar sobreposição da Zona Segura do Instagram"
        >
          <Shield className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Zona Segura IG</span>
        </button>

        <div className="w-px h-4 bg-white/15 mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={() => (isPlayingAnim ? stopAnimations() : playAnimations())}
          className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
            isPlayingAnim
              ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
              : hasAnimatedText
              ? 'bg-[#845EF7]/25 text-purple-200 border border-[#845EF7]/45 hover:bg-[#845EF7]/40'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
          title={isPlayingAnim ? 'Parar prévia da animação' : 'Reproduzir animações das camadas'}
        >
          {isPlayingAnim ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
          <span className="hidden sm:inline">{isPlayingAnim ? 'Parar' : 'Animar'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (timelineOpen) setScrubTimeSec(null);
            setTimelineOpen(!timelineOpen);
          }}
          className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
            timelineOpen
              ? 'bg-[#845EF7] text-white shadow'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
          title="Abrir barra de Linha do Tempo e Transições"
        >
          <Clock className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Linha do Tempo</span>
        </button>

        <button
          type="button"
          disabled={isExportingVideo}
          onClick={() => exportStoryVideo(stories.length > 1 ? 'all' : 'current')}
          className="px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 text-slate-200 hover:text-white hover:bg-white/10 transition whitespace-nowrap shrink-0 disabled:opacity-50"
          title={
            stories.length > 1
              ? `Exportar sequência completa (${stories.length} Stories) como vídeo HD`
              : 'Exportar Story animado como vídeo 1080×1920'
          }
        >
          <Film className="w-3.5 h-3.5 text-[#FF6B8B]" />
          <span className="hidden lg:inline">
            {isExportingVideo ? `${videoExportProgress}%` : 'Vídeo'}
          </span>
        </button>

        <div className="w-px h-4 bg-white/15 mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={() => setStoryPreviewOpen(true)}
          className="px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 text-slate-200 hover:text-white hover:bg-white/10 transition whitespace-nowrap shrink-0"
          title="Prévia em tela cheia estilo Instagram Stories (Atalho: P)"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#845EF7]" />
          <span className="hidden md:inline">Prévia IG</span>
        </button>

        <button
          type="button"
          onClick={() => setShowShortcuts((v) => !v)}
          className={`hidden lg:flex w-7 h-7 rounded-full items-center justify-center transition shrink-0 ${
            showShortcuts ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white hover:bg-white/10'
          }`}
          title="Ver atalhos de teclado"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Multi-Format Switcher Strip (with Magic Resize) + Panorama Carousel Mode */}
      <div className="flex items-center justify-center gap-1.5 flex-wrap max-w-full shrink-0">
        <div className="studio-panel rounded-full px-1 py-0.5 flex items-center gap-0.5 border border-white/10 shadow-md">
          {CANVAS_FORMATS.map((fmt) => {
            const active = canvasFormat === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => changeCanvasFormat(fmt.id)}
                title={`${fmt.label} (${fmt.width}×${fmt.height}) — Redimensionamento Inteligente`}
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#845EF7] text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {fmt.shortLabel}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            if (isPlayingAnim) stopAnimations();
            setPanoramaMode(!panoramaMode);
          }}
          title="Alternar Modo Panorama lado a lado para revisar e montar carrosséis contínuos"
          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 border transition whitespace-nowrap ${
            panoramaMode
              ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200 shadow'
              : 'studio-panel border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
          }`}
        >
          <Columns2 className="w-3 h-3" />
          <span>{panoramaMode ? 'Sair Panorama' : `Panorama (${stories.length})`}</span>
        </button>

        <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-slate-400">
          {canvasFormatSpec.width}×{canvasFormatSpec.height}
        </span>
        {projectAudio && (
          <button
            type="button"
            onClick={() => setTimelineOpen(true)}
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 border transition ${
              projectAudio.enabled
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                : 'bg-slate-800/80 border-white/10 text-slate-400'
            }`}
            title="Abrir controles da trilha sonora na Linha do Tempo"
          >
            <Music className="w-3 h-3" />
            <span className="max-w-[110px] truncate">{projectAudio.name}</span>
          </button>
        )}
      </div>

      {/* Keyboard Shortcuts Cheat-Sheet Popover */}
      {showShortcuts && (
        <div className="absolute top-14 right-4 z-40 w-64 studio-panel rounded-2xl p-3 border border-white/15 shadow-2xl text-[11px] space-y-1.5">
          <div className="flex items-center justify-between pb-1 border-b border-white/10">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-[#845EF7]" /> Atalhos Rápidos
            </span>
            <button
              type="button"
              onClick={() => setShowShortcuts(false)}
              className="text-slate-400 hover:text-white text-xs font-bold px-1"
            >
              ×
            </button>
          </div>
          {[
            ['Shift + Clique', 'Selecionar várias camadas'],
            ['Ctrl + G', 'Agrupar selecionadas'],
            ['Ctrl + Shift + G', 'Desagrupar camadas'],
            ['Alt + Arrastar', 'Clonar camada no local'],
            ['Ctrl + D', 'Duplicar camada'],
            ['Ctrl + Z / Y', 'Desfazer / Refazer'],
            ['Setas / Shift+Seta', 'Mover 4px / 24px'],
            ['[  ou  ]', 'Descer / Subir camada'],
            ['L', 'Travar / Destravar'],
            ['G', 'Zona Segura IG'],
            ['P', 'Prévia Tela Cheia IG'],
            ['Del / Esc', 'Excluir / Desselecionar'],
          ].map(([k, desc]) => (
            <div key={k} className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-purple-200">{k}</span>
              <span className="text-slate-300 text-right">{desc}</span>
            </div>
          ))}
        </div>
      )}

      {/* Snap Magnetic Feedback */}
      {guides.label && (
        <div className="absolute top-14 z-30 px-3 py-1 rounded-full bg-[#845EF7] text-white text-[11px] font-bold shadow-lg flex items-center gap-1.5 pointer-events-none">
          <Magnet className="w-3 h-3" />
          <span>{guides.label}</span>
        </div>
      )}

      {/* Eyedropper Helper Banner */}
      {toolMode === 'eyedropper' && (
        <div className="absolute top-14 z-30 px-3.5 py-1.5 rounded-full bg-[#131A2E] border border-[#845EF7]/60 text-white text-xs font-semibold shadow-xl flex items-center gap-2 pointer-events-none">
          <Pipette className="w-3.5 h-3.5 text-[#FF6B8B]" />
          <span>Toque em qualquer ponto da imagem para capturar a cor exata</span>
        </div>
      )}

      {/* Responsive Multi-Format Stage OR Panorama Side-by-Side Carousel Strip */}
      {panoramaMode ? (
        <div className="flex-1 w-full min-h-0 flex flex-col items-center justify-center gap-3 px-2 overflow-hidden">
          {/* Panorama Action Bar */}
          <div className="studio-panel rounded-2xl px-3 py-2 border border-emerald-400/30 flex items-center justify-between gap-2 flex-wrap max-w-full shadow-xl text-xs">
            <div className="flex items-center gap-1.5">
              <Columns2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-bold text-white">Modo Panorama Contínuo</span>
              <span className="text-[11px] text-slate-400 hidden md:inline">
                · Clique no slide para selecionar ou clique duas vezes para editar
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => applyCarouselAutoBadges('both')}
                className="px-2.5 py-1 rounded-lg bg-[#845EF7]/25 hover:bg-[#845EF7]/40 border border-[#845EF7]/45 text-[11px] font-bold text-purple-100 flex items-center gap-1 transition"
                title="Adicionar numeração 01/N e setas ARRASTE → em todos os slides"
              >
                <Hash className="w-3 h-3" /> 01/{String(stories.length).padStart(2, '0')} + Arraste →
              </button>
              <button
                type="button"
                onClick={() => applyCarouselAutoBadges('clear')}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 transition"
                title="Remover numeração e setas automáticas"
              >
                Limpar Selos
              </button>
              <button
                type="button"
                onClick={exportCarouselStripPng}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[11px] font-bold text-emerald-200 flex items-center gap-1 transition"
              >
                <GalleryHorizontalEnd className="w-3 h-3" /> Baixar Faixa PNG
              </button>
            </div>
          </div>

          {/* Continuous Edge-to-Edge Scrollable Strip */}
          <div className="w-full flex-1 min-h-0 overflow-x-auto overflow-y-hidden flex items-center px-3 py-2">
            <div className="flex items-stretch mx-auto">
              {stories.map((st, idx) => {
                const isActive = st.id === currentStoryId;
                return (
                  <div
                    key={st.id}
                    onClick={() => selectStory(st.id)}
                    onDoubleClick={() => {
                      selectStory(st.id);
                      setPanoramaMode(false);
                    }}
                    className={`relative shrink-0 cursor-pointer transition-all group border-y-2 ${
                      idx === 0 ? 'rounded-l-2xl border-l-2' : 'border-l border-l-dashed border-l-white/25'
                    } ${
                      idx === stories.length - 1 ? 'rounded-r-2xl border-r-2' : ''
                    } ${
                      isActive
                        ? 'border-[#845EF7] ring-2 ring-[#845EF7]/70 z-10'
                        : 'border-white/15 hover:border-white/35'
                    } overflow-hidden bg-[#0C101C] shadow-2xl`}
                    style={{
                      aspectRatio: `${canvasFormatSpec.width} / ${canvasFormatSpec.height}`,
                      height: 'min(56vh, 420px)',
                    }}
                  >
                    <PanoramaSlideCanvas
                      story={st}
                      brand={brand}
                      canvasFormat={canvasFormat}
                      canvasFormatSpec={canvasFormatSpec}
                      assetRevision={assetRevision}
                    />
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-sm border border-white/15 text-[10px] font-bold text-white flex items-center gap-1">
                      <span className="font-mono text-[#FF6B8B]">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="max-w-[90px] truncate">{st.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectStory(st.id);
                        setPanoramaMode(false);
                      }}
                      className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-[#845EF7] text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition shadow-lg"
                    >
                      Editar Slide
                    </button>
                  </div>
                );
              })}

              {/* Add Slide Card at end of Panorama */}
              <button
                type="button"
                onClick={addStory}
                className="ml-3 shrink-0 w-24 rounded-2xl border-2 border-dashed border-white/15 hover:border-[#845EF7] bg-[#0B1020]/70 hover:bg-[#845EF7]/10 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-white transition"
                style={{ height: 'min(56vh, 420px)' }}
                title="Adicionar novo slide ao carrossel"
              >
                <Plus className="w-6 h-6 text-[#845EF7]" />
                <span className="text-[11px] font-bold text-center px-2">Novo Slide</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 w-full min-h-0 flex items-center justify-center px-2 overflow-hidden relative">
          <div
            className="relative rounded-2xl shadow-2xl border border-white/15 bg-[#0C101C] transition-all duration-200"
            style={{
              aspectRatio: `${canvasFormatSpec.width} / ${canvasFormatSpec.height}`,
              height:
                canvasFormatSpec.height >= 1600
                  ? 'min(100%, calc(100vh - 236px))'
                  : 'min(94%, calc(100vh - 252px))',
              maxWidth: '100%',
              transform: `scale(${zoom})`,
            }}
          >
            <canvas
              ref={canvasRef}
              width={canvasFormatSpec.width}
              height={canvasFormatSpec.height}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`w-full h-full block rounded-2xl touch-none ${cursorClass}`}
            />

            {/* Live Reels Animation Playback Bar */}
            {isPlayingAnim && (
              <div className="absolute inset-x-3 bottom-3 px-3 py-2 rounded-xl bg-[#070A13]/85 backdrop-blur-md border border-white/15 flex items-center gap-2.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={stopAnimations}
                  className="w-6 h-6 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 flex items-center justify-center shrink-0 transition"
                  title="Parar prévia"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
                <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full accent-grad rounded-full"
                    style={{ width: `${Math.min(100, (animProgress / Math.max(0.1, animTotalDuration)) * 100)}%` }}
                  />
                </div>
                <span className="text-[10.5px] font-mono tabular-nums text-slate-200 shrink-0">
                  {animProgress.toFixed(1)}s / {animTotalDuration.toFixed(1)}s
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compact Motion Timeline & Story Transition Drawer */}
      {timelineOpen && currentStory && (
        <div className="w-full max-w-2xl studio-panel rounded-2xl p-2.5 border border-[#845EF7]/35 shadow-2xl space-y-2 text-[11px] shrink-0">
          {/* Timeline Controls Header */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => (isPlayingAnim ? stopAnimations() : playAnimations())}
                className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition ${
                  isPlayingAnim
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                    : 'accent-grad text-white'
                }`}
              >
                {isPlayingAnim ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
                <span>{isPlayingAnim ? 'Parar' : 'Play'}</span>
              </button>
              <span className="font-mono tabular-nums text-slate-300 text-[10.5px]">
                {(isPlayingAnim ? animProgress : scrubTimeSec ?? 0).toFixed(1)}s /{' '}
                {animTotalDuration.toFixed(1)}s
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Story Transition Selector */}
              <div className="flex items-center gap-1 bg-[#090D18] border border-white/10 rounded-lg px-2 py-0.5">
                <span className="text-[10px] text-slate-400">Transição:</span>
                <select
                  value={currentStory.transition || 'fade'}
                  onChange={(e) =>
                    updateCurrentStory(
                      (s) => ({ ...s, transition: e.target.value as StoryTransitionType }),
                      true
                    )
                  }
                  className="bg-transparent text-slate-100 text-[10.5px] font-semibold outline-none cursor-pointer"
                >
                  <option value="none" className="bg-[#0B1020]">Sem</option>
                  <option value="fade" className="bg-[#0B1020]">Crossfade</option>
                  <option value="slide-left" className="bg-[#0B1020]">Deslizar</option>
                  <option value="zoom" className="bg-[#0B1020]">Zoom</option>
                  <option value="wipe-up" className="bg-[#0B1020]">Cortina</option>
                </select>
              </div>

              {/* Story Custom Duration */}
              <div className="flex items-center gap-1 bg-[#090D18] border border-white/10 rounded-lg px-2 py-0.5">
                <span className="text-[10px] text-slate-400">Tempo:</span>
                <select
                  value={currentStory.durationSec ?? 0}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateCurrentStory(
                      (s) => ({ ...s, durationSec: v > 0 ? v : undefined }),
                      true
                    );
                  }}
                  className="bg-transparent text-slate-100 text-[10.5px] font-semibold outline-none cursor-pointer"
                >
                  <option value={0} className="bg-[#0B1020]">Auto</option>
                  <option value={3} className="bg-[#0B1020]">3s</option>
                  <option value={5} className="bg-[#0B1020]">5s</option>
                  <option value={7} className="bg-[#0B1020]">7s</option>
                  <option value={10} className="bg-[#0B1020]">10s</option>
                </select>
              </div>

              <button
                type="button"
                disabled={isExportingVideo}
                onClick={() => exportStoryVideo('current')}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-100 flex items-center gap-1 transition disabled:opacity-50"
                title="Exportar vídeo deste Story"
              >
                <Film className="w-3 h-3 text-[#FF6B8B]" />
                <span>{isExportingVideo ? `${videoExportProgress}%` : 'Story'}</span>
              </button>

              {stories.length > 1 && (
                <button
                  type="button"
                  disabled={isExportingVideo}
                  onClick={() => exportStoryVideo('all')}
                  className="px-2 py-1 rounded-lg bg-[#845EF7]/25 hover:bg-[#845EF7]/40 border border-[#845EF7]/45 text-[10.5px] font-semibold text-purple-100 flex items-center gap-1 transition disabled:opacity-50"
                  title="Exportar vídeo de toda a sequência com transições"
                >
                  <Film className="w-3 h-3 text-[#845EF7]" />
                  <span>Sequência ({stories.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Video Export Live Progress */}
          {isExportingVideo && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-purple-200 font-semibold">
                <span>{videoExportLabel || 'Renderizando vídeo 1080×1920...'}</span>
                <span className="font-mono tabular-nums">{videoExportProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full accent-grad transition-all duration-150"
                  style={{ width: `${videoExportProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Interactive Playhead Scrubber */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-500 w-7">0.0s</span>
            <input
              type="range"
              min={0}
              max={animTotalDuration}
              step={0.05}
              value={isPlayingAnim ? animProgress : scrubTimeSec ?? 0}
              onChange={(e) => {
                if (isPlayingAnim) stopAnimations();
                setScrubTimeSec(Number(e.target.value));
              }}
              className="studio-slider flex-1"
              title="Arraste para inspecionar as animações quadro a quadro"
            />
            <span className="text-[10px] font-mono text-slate-500 w-8 text-right">
              {animTotalDuration.toFixed(1)}s
            </span>
          </div>

          {/* Timeline Mode Tabs: Camadas | Legendas Reels */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center bg-[#090D18] border border-white/10 rounded-lg p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setTimelineTab('layers')}
                className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold transition ${
                  timelineTab === 'layers'
                    ? 'bg-[#845EF7] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Camadas ({currentStory.layers.filter((l) => l.visible).length})
              </button>
              <button
                type="button"
                onClick={() => setTimelineTab('captions')}
                className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 transition ${
                  timelineTab === 'captions'
                    ? 'bg-[#FF6B8B] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Legendas Reels</span>
                {currentStory.reelsCaptions?.enabled && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                )}
              </button>
            </div>

            {timelineTab === 'captions' && (
              <label className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(currentStory.reelsCaptions?.enabled)}
                  onChange={(e) => updateReelsCaptions({ enabled: e.target.checked }, true)}
                  className="accent-[#FF6B8B]"
                />
                Ativar no Vídeo
              </label>
            )}
          </div>

          {timelineTab === 'captions' ? (
            <div className="space-y-2 p-2 rounded-xl bg-[#090D18]/90 border border-[#FF6B8B]/25">
              {/* Reels Caption Style + Accent + Position */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 flex-wrap">
                  {(
                    [
                      { id: 'karaoke-pop', label: 'Karaoke Pop' },
                      { id: 'box-bold', label: 'Caixa Bold' },
                      { id: 'neon-reels', label: 'Neon Reels' },
                      { id: 'editorial-pill', label: 'Pill Clean' },
                    ] as Array<{ id: ReelsCaptionStyle; label: string }>
                  ).map((st) => {
                    const active = (currentStory.reelsCaptions?.style || 'karaoke-pop') === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => updateReelsCaptions({ enabled: true, style: st.id }, true)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                          active ? 'bg-[#FF6B8B] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  {['#FACC15', '#845EF7', '#FF6B8B', '#34D399', '#38BDF8'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => updateReelsCaptions({ enabled: true, accentColor: col }, true)}
                      className={`w-4 h-4 rounded-full border ${
                        (currentStory.reelsCaptions?.accentColor || '#FACC15') === col
                          ? 'border-white scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: col }}
                      title={`Cor de destaque ${col}`}
                    />
                  ))}
                  <span className="text-[9.5px] text-slate-400 ml-1">Altura</span>
                  <input
                    type="range"
                    min={20}
                    max={86}
                    value={currentStory.reelsCaptions?.yPercent ?? 74}
                    onChange={(e) => updateReelsCaptions({ yPercent: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    className="studio-slider w-16"
                    title="Posição vertical da legenda"
                  />
                </div>
              </div>

              {/* Quick Auto-Split Script Input */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={quickScriptText}
                  onChange={(e) => setQuickScriptText(e.target.value)}
                  placeholder="Cole uma fala completa para dividir automaticamente no tempo..."
                  className="flex-1 bg-[#0B1020] border border-white/10 focus:border-[#FF6B8B] rounded-lg px-2.5 py-1 text-[10.5px] text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const raw = quickScriptText.trim();
                    if (!raw) {
                      showToast('Digite ou cole uma frase para gerar as legendas.');
                      return;
                    }
                    const words = raw.split(/\s+/).filter(Boolean);
                    const chunks: string[] = [];
                    for (let i = 0; i < words.length; i += 4) {
                      chunks.push(words.slice(i, i + 4).join(' '));
                    }
                    const totalDur = Math.max(3.6, animTotalDuration);
                    const sliceDur = totalDur / Math.max(1, chunks.length);
                    const cues: ReelsCaptionCue[] = chunks.map((txt, idx) => ({
                      id: `cue_${Date.now()}_${idx}`,
                      startSec: Number((idx * sliceDur).toFixed(2)),
                      endSec: Number(((idx + 1) * sliceDur).toFixed(2)),
                      text: txt,
                    }));
                    updateReelsCaptions({ enabled: true, cues }, true);
                    setQuickScriptText('');
                    showToast(`${cues.length} blocos de legenda sincronizados!`);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#845EF7]/25 hover:bg-[#845EF7]/40 border border-[#845EF7]/45 text-[10px] font-bold text-purple-100 whitespace-nowrap transition"
                >
                  Auto-Sincronizar
                </button>
              </div>

              {/* Timed Cues List */}
              <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                {(currentStory.reelsCaptions?.cues || []).map((cue, idx) => {
                  const cues = currentStory.reelsCaptions?.cues || [];
                  const updateCue = (patch: Partial<ReelsCaptionCue>, commit = false) => {
                    const next = cues.map((c) => (c.id === cue.id ? { ...c, ...patch } : c));
                    updateReelsCaptions({ enabled: true, cues: next }, commit);
                  };
                  return (
                    <div
                      key={cue.id}
                      className="flex items-center gap-1.5 bg-[#0B1020] border border-white/10 rounded-lg px-2 py-1"
                    >
                      <input
                        type="number"
                        step={0.2}
                        min={0}
                        max={15}
                        value={cue.startSec}
                        onChange={(e) => updateCue({ startSec: Math.max(0, Number(e.target.value)) })}
                        onBlur={commitHistory}
                        className="w-11 bg-slate-900 border border-white/10 rounded px-1 py-0.5 text-[10px] font-mono text-slate-200 text-center outline-none"
                        title="Início (s)"
                      />
                      <span className="text-slate-500 text-[10px]">→</span>
                      <input
                        type="number"
                        step={0.2}
                        min={0.2}
                        max={15}
                        value={cue.endSec}
                        onChange={(e) => updateCue({ endSec: Math.max(cue.startSec + 0.2, Number(e.target.value)) })}
                        onBlur={commitHistory}
                        className="w-11 bg-slate-900 border border-white/10 rounded px-1 py-0.5 text-[10px] font-mono text-slate-200 text-center outline-none"
                        title="Fim (s)"
                      />
                      <input
                        type="text"
                        value={cue.text}
                        onChange={(e) => updateCue({ text: e.target.value })}
                        onBlur={commitHistory}
                        placeholder={`Fala ${idx + 1}...`}
                        className="flex-1 bg-transparent text-[10.5px] text-white outline-none min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = cues.filter((c) => c.id !== cue.id);
                          updateReelsCaptions({ cues: next }, true);
                        }}
                        className="p-0.5 text-slate-500 hover:text-rose-300"
                        title="Remover bloco"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    const prevCues = currentStory.reelsCaptions?.cues || [];
                    const lastEnd = prevCues.length > 0 ? prevCues[prevCues.length - 1].endSec : 0;
                    const nextCue: ReelsCaptionCue = {
                      id: `cue_${Date.now()}`,
                      startSec: Number(lastEnd.toFixed(1)),
                      endSec: Number((lastEnd + 2.0).toFixed(1)),
                      text: prevCues.length === 0 ? 'Seu gancho de impacto aqui' : 'Próxima frase sincronizada',
                    };
                    updateReelsCaptions({ enabled: true, cues: [...prevCues, nextCue] }, true);
                  }}
                  className="w-full py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-dashed border-white/15 text-[10px] font-bold text-slate-300 hover:text-white transition"
                >
                  + Adicionar Bloco de Legenda
                </button>
              </div>
            </div>
          ) : (
            /* Layer Timing Tracks */
            <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
              {[...currentStory.layers]
                .filter((l) => l.visible)
                .reverse()
                .map((layer) => {
                  const isSel = layer.id === selectedLayerId;
                  const anim = layer.animation;
                  const hasAnim = Boolean(anim && anim.type !== 'none');
                  const delay = hasAnim ? Math.max(0, anim!.delay || 0) : 0;
                  const dur = hasAnim ? Math.max(0.3, anim!.duration || 1.0) : animTotalDuration;
                const leftPct = Math.min(92, (delay / Math.max(0.5, animTotalDuration)) * 100);
                const widthPct = Math.max(
                  8,
                  Math.min(100 - leftPct, (dur / Math.max(0.5, animTotalDuration)) * 100)
                );

                return (
                  <div
                    key={layer.id}
                    onClick={() => selectLayer(layer.id)}
                    className={`flex items-center gap-2 px-2 py-1 rounded-lg cursor-pointer transition ${
                      isSel
                        ? 'bg-[#845EF7]/20 border border-[#845EF7]/50'
                        : 'bg-[#090D18]/80 border border-white/5 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="w-24 truncate font-semibold text-slate-200 shrink-0">
                      {layer.name}
                    </span>
                    <div className="flex-1 h-4 rounded bg-slate-900/90 relative overflow-hidden">
                      <div
                        className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center text-[9.5px] font-bold truncate ${
                          hasAnim
                            ? 'accent-grad text-white shadow-sm'
                            : 'bg-slate-700/70 text-slate-300'
                        }`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      >
                        {hasAnim ? `${anim!.type} (${delay.toFixed(1)}s)` : 'Estático'}
                      </div>
                    </div>
                    {isSel && (
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateLayer(
                              layer.id,
                              (l) => ({
                                ...l,
                                animation: {
                                  type: l.animation?.type && l.animation.type !== 'none' ? l.animation.type : 'fade',
                                  duration: l.animation?.duration ?? 1.0,
                                  delay: Number(Math.max(0, (l.animation?.delay ?? 0) - 0.2).toFixed(1)),
                                },
                              }),
                              true
                            )
                          }
                          className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                          title="Antecipar entrada (-0.2s)"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateLayer(
                              layer.id,
                              (l) => ({
                                ...l,
                                animation: {
                                  type: l.animation?.type && l.animation.type !== 'none' ? l.animation.type : 'fade',
                                  duration: l.animation?.duration ?? 1.0,
                                  delay: Number(Math.min(3.5, (l.animation?.delay ?? 0) + 0.2).toFixed(1)),
                                },
                              }),
                              true
                            )
                          }
                          className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                          title="Atrasar entrada (+0.2s)"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {/* Hidden Audio File Input */}
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/aac,audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadProjectAudio(file);
              e.target.value = '';
            }}
          />

          {/* Local Audio Soundtrack Row (MP3/WAV Trim + Volume + Smooth Fade-out) */}
          <div className="rounded-xl bg-[#090D18]/90 border border-white/10 p-2 space-y-2">
            {!projectAudio ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-slate-300 font-semibold flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#FF6B8B]" />
                  Trilha Sonora (mixada direto no vídeo)
                </span>
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-[#845EF7]/25 hover:bg-[#845EF7]/40 border border-[#845EF7]/45 text-[10.5px] font-bold text-purple-100 flex items-center gap-1.5 transition"
                >
                  <Upload className="w-3 h-3" /> Importar MP3 / WAV
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="font-bold text-slate-100 truncate max-w-[170px]">
                      {projectAudio.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      ({Math.round(projectAudio.durationSec)}s)
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateProjectAudio({ enabled: !projectAudio.enabled })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 border transition ${
                        projectAudio.enabled
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-slate-800 border-white/10 text-slate-400'
                      }`}
                      title={projectAudio.enabled ? 'Silenciar trilha' : 'Ativar trilha'}
                    >
                      {projectAudio.enabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                      {projectAudio.enabled ? 'Ativo' : 'Mudo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold"
                    >
                      Trocar
                    </button>
                    <button
                      type="button"
                      onClick={removeProjectAudio}
                      className="p-1 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      title="Remover áudio"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="flex justify-between text-[9.5px] text-slate-400 mb-0.5">
                      <span>Início (Trecho)</span>
                      <span className="font-mono text-slate-200">{projectAudio.startSec.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.5, Number((projectAudio.durationSec - 1).toFixed(1)))}
                      step={0.5}
                      value={projectAudio.startSec}
                      onChange={(e) => updateProjectAudio({ startSec: Number(e.target.value) })}
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9.5px] text-slate-400 mb-0.5">
                      <span>Volume</span>
                      <span className="font-mono text-slate-200">{projectAudio.volume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={projectAudio.volume}
                      onChange={(e) => updateProjectAudio({ volume: Number(e.target.value) })}
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9.5px] text-slate-400 mb-0.5">
                      <span>Fade-out</span>
                      <span className="font-mono text-slate-200">{projectAudio.fadeOutSec.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3.0}
                      step={0.2}
                      value={projectAudio.fadeOutSec}
                      onChange={(e) => updateProjectAudio({ fadeOutSec: Number(e.target.value) })}
                      className="studio-slider"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expandable Safe-Zone & Canvas Alignment Tray (when selected layer + Alinhar active) */}
      {selectedLayer && selectedLayer.type !== 'brush' && showAlignTray && !isPlayingAnim && (
        <div className="studio-panel rounded-2xl px-2 py-1.5 border border-[#845EF7]/40 shadow-2xl flex items-center gap-1 max-w-full overflow-x-auto shrink-0">
          <span className="text-[10px] font-bold text-slate-400 px-1.5 whitespace-nowrap">Zona Segura:</span>
          {(
            [
              { id: 'left', label: 'Esq.', icon: <AlignStartVertical className="w-3.5 h-3.5" /> },
              { id: 'center-h', label: 'Centro H', icon: <AlignCenterVertical className="w-3.5 h-3.5" /> },
              { id: 'right', label: 'Dir.', icon: <AlignEndVertical className="w-3.5 h-3.5" /> },
              { id: 'top', label: 'Topo', icon: <AlignStartHorizontal className="w-3.5 h-3.5" /> },
              { id: 'center-v', label: 'Centro V', icon: <AlignCenterHorizontal className="w-3.5 h-3.5" /> },
              { id: 'bottom', label: 'Base', icon: <AlignEndHorizontal className="w-3.5 h-3.5" /> },
              { id: 'center-both', label: 'Centro', icon: <Crosshair className="w-3.5 h-3.5" /> },
              { id: 'reset-rotation', label: '0°', icon: <RotateCcw className="w-3.5 h-3.5" /> },
            ] as Array<{ id: LayerAlignMode; label: string; icon: React.ReactNode }>
          ).map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => alignLayer(selectedLayer.id, a.id)}
              title={`Alinhar: ${a.label}`}
              className="px-2 py-1 rounded-lg bg-[#0B1020] hover:bg-[#845EF7] text-slate-200 hover:text-white text-[10.5px] font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
            >
              {a.icon}
              <span className="hidden sm:inline">{a.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Bottom Floating Bar: Selected Layer Quick-Action Bar + Compact Zoom */}
      <div className="flex items-center justify-center gap-2 flex-wrap max-w-full shrink-0">
        {selectedLayer && !isPlayingAnim && !panoramaMode ? (
          <div className="studio-panel rounded-full px-2 py-1 border border-[#845EF7]/35 shadow-xl flex items-center gap-0.5 text-xs max-w-full overflow-x-auto">
            {(selectedLayer.type === 'sticker' ||
              selectedLayer.type === 'widget' ||
              selectedLayer.type === 'shape' ||
              selectedLayer.type === 'before-after' ||
              (selectedLayer.type === 'image' && selectedLayer.shape === 'polaroid')) && (
              <button
                type="button"
                onClick={() => setQuickEditLayerId(selectedLayer.id)}
                className="px-2.5 py-1 rounded-full bg-[#845EF7]/25 hover:bg-[#845EF7] text-white font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3 h-3" /> Editar
              </button>
            )}

            {(selectedLayerIds.length >= 2 || selectedLayer.groupId) && (
              selectedLayer.groupId ? (
                <button
                  type="button"
                  onClick={ungroupSelectedLayers}
                  className="px-2 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
                  title="Desagrupar camadas (Ctrl+Shift+G)"
                >
                  <Ungroup className="w-3 h-3" />
                  <span className="hidden sm:inline">Desagrupar ({selectedLayerIds.length})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={groupSelectedLayers}
                  className="px-2 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
                  title="Agrupar camadas selecionadas (Ctrl+G)"
                >
                  <Group className="w-3 h-3" />
                  <span className="hidden sm:inline">Agrupar ({selectedLayerIds.length})</span>
                </button>
              )
            )}

            {selectedLayer.type === 'image' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const nextFit = selectedLayer.fitMode === 'contain' ? 'cover' : 'contain';
                    updateLayer(
                      selectedLayer.id,
                      (l) =>
                        l.type === 'image'
                          ? {
                              ...l,
                              fitMode: nextFit,
                              cropZoom: 1,
                              cropX: 0,
                              cropY: 0,
                              letterboxMode: l.letterboxMode || 'blur',
                            }
                          : l,
                      true
                    );
                    showToast(
                      nextFit === 'contain'
                        ? 'Modo Foto inteira ativado (sem cortar bordas).'
                        : 'Modo Preencher ativado.'
                    );
                  }}
                  className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 border ${
                    selectedLayer.fitMode === 'contain'
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100'
                      : 'bg-slate-800 hover:bg-slate-700 border-white/10 text-slate-100'
                  }`}
                  title={
                    selectedLayer.fitMode === 'contain'
                      ? 'Mostrando foto inteira — toque para alternar para Preencher'
                      : 'Preenchendo moldura — toque para mostrar Foto inteira sem cortes'
                  }
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>{selectedLayer.fitMode === 'contain' ? 'Foto inteira' : 'Preencher'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickEditLayerId(selectedLayer.id)}
                  className="px-2.5 py-1 rounded-full bg-[#845EF7]/25 hover:bg-[#845EF7] text-white font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
                  title="Ajustar posição e zoom da imagem dentro da moldura"
                >
                  <Crop className="w-3 h-3" />
                  <span>Ajustar enquadramento</span>
                </button>
                <label
                  className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer border border-white/10"
                  title="Trocar foto desta camada preservando posição e moldura"
                >
                  <Upload className="w-3 h-3 text-[#845EF7]" />
                  <span>Trocar Foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void replaceImageLayerPhoto(selectedLayer.id, file);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setMagicCutoutLayerId(selectedLayer.id)}
                  className="px-2 py-1 rounded-full bg-[#FF6B8B]/20 hover:bg-[#FF6B8B]/40 text-pink-100 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
                  title="Remover fundo mágico e transformar foto em figurinha PNG"
                >
                  <Wand2 className="w-3 h-3 text-[#FF6B8B]" />
                  <span className="hidden sm:inline">Recortar Fundo</span>
                </button>
              </>
            )}

            {selectedLayer.type === 'grid' && (() => {
              const cellIdx = Math.max(
                0,
                Math.min(selectedLayer.cells.length - 1, activeGridCellIdx ?? 0)
              );
              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeGridCellIdx === null) setActiveGridCellIdx(0);
                      setQuickEditLayerId(selectedLayer.id);
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#845EF7]/25 hover:bg-[#845EF7] text-white font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
                    title="Editar foto e enquadramento da célula selecionada"
                  >
                    <Crop className="w-3 h-3" />
                    <span>Ajustar célula {cellIdx + 1}</span>
                  </button>
                  <label
                    className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer border border-white/10"
                    title={`Trocar foto da célula ${cellIdx + 1} preservando a grade`}
                  >
                    <Upload className="w-3 h-3 text-[#845EF7]" />
                    <span>Trocar Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const prevCell = selectedLayer.cells[cellIdx];
                          const hadCustom = Boolean(
                            prevCell && hasCustomFraming(prevCell.zoom, prevCell.offsetX, prevCell.offsetY)
                          );
                          const assetId = await assetStore.registerFile(file);
                          updateLayer(
                            selectedLayer.id,
                            (l) =>
                              l.type === 'grid'
                                ? {
                                    ...l,
                                    cells: l.cells.map((c, idx) =>
                                      idx === cellIdx ? { ...c, assetId, zoom: 1, offsetX: 0, offsetY: 0 } : c
                                    ),
                                  }
                                : l,
                            true
                          );
                          showToast(
                            hadCustom
                              ? `Foto da célula ${cellIdx + 1} trocada · enquadramento centralizado para a nova imagem.`
                              : `Foto da célula ${cellIdx + 1} atualizada preservando a grade!`
                          );
                        } catch {
                          showToast('Não foi possível carregar a foto para a célula.');
                        }
                      }}
                    />
                  </label>
                </>
              );
            })()}

            {selectedLayer.type !== 'brush' && (
              <button
                type="button"
                onClick={() => setShowAlignTray((v) => !v)}
                className={`px-2 py-1 rounded-full font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 ${
                  showAlignTray
                    ? 'bg-[#845EF7] text-white'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
                title="Alinhamento automático na tela e Zona Segura IG"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Alinhar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => duplicateLayer(selectedLayer.id)}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 hover:text-white transition shrink-0"
              title="Duplicar camada (Ctrl+D ou Alt+Arrastar)"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => moveLayerIndex(selectedLayer.id, 'up')}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 hover:text-white transition shrink-0"
              title="Trazer camada para frente (])"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => moveLayerIndex(selectedLayer.id, 'down')}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 hover:text-white transition shrink-0"
              title="Enviar camada para trás ([)"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                updateLayer(selectedLayer.id, (l) => ({ ...l, locked: !l.locked }), true)
              }
              className={`p-1.5 rounded-full transition shrink-0 ${
                selectedLayer.locked
                  ? 'bg-amber-500/25 text-amber-300'
                  : 'hover:bg-white/10 text-slate-200 hover:text-white'
              }`}
              title={selectedLayer.locked ? 'Destravar camada (L)' : 'Travar camada (L)'}
            >
              {selectedLayer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>

            <div className="w-px h-3.5 bg-white/15 mx-0.5 shrink-0" />

            <button
              type="button"
              onClick={() => copyLayerStyle(selectedLayer.id)}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 hover:text-white transition shrink-0"
              title="Copiar estilo e animação desta camada"
            >
              <PaintBucket className="w-3.5 h-3.5 text-amber-300" />
            </button>
            {copiedLayerStyle && (
              <button
                type="button"
                onClick={() => pasteLayerStyle(selectedLayer.id)}
                className="px-2 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
                title="Colar estilo copiado nesta camada"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span className="hidden md:inline">Colar Estilo</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => exportIsolatedLayerPng(selectedLayer.id, 'copy')}
              className="px-2 py-1 rounded-full hover:bg-white/10 text-slate-200 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
              title="Copiar camada como PNG transparente recortado"
            >
              <ClipboardCopy className="w-3 h-3 text-[#845EF7]" />
              <span className="hidden md:inline">PNG</span>
            </button>
            <button
              type="button"
              onClick={() => exportIsolatedLayerPng(selectedLayer.id, 'download')}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition shrink-0"
              title="Baixar camada como PNG transparente"
            >
              <Download className="w-3.5 h-3.5 text-[#FF6B8B]" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedLayer.locked) {
                  showToast('Camada travada. Destrave para excluir.');
                  return;
                }
                deleteLayer(selectedLayer.id);
              }}
              className="p-1.5 rounded-full hover:bg-rose-500/25 text-slate-300 hover:text-rose-300 transition shrink-0"
              title="Excluir camada (Delete)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        <div className="studio-panel rounded-full px-2.5 py-1 flex items-center gap-1.5 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setZoom(Math.max(0.5, Number((zoom - 0.1).toFixed(2))))}
            className="text-slate-300 hover:text-white p-1"
            title="Diminuir zoom"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono tabular-nums font-semibold text-slate-200 w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(Math.min(1.6, Number((zoom + 0.1).toFixed(2))))}
            className="text-slate-300 hover:text-white p-1"
            title="Aumentar zoom"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-3.5 bg-white/15" />
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="text-[11px] font-bold text-[#845EF7] hover:text-purple-300 flex items-center gap-1"
          >
            <Maximize2 className="w-3 h-3" /> <span className="hidden sm:inline">Enquadrar</span>
          </button>
        </div>
      </div>
    </section>
  );
};
