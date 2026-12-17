export interface DocStep {
  title: string;
  detail: string;
}

export interface DocTable {
  headers: string[];
  rows: string[][];
}

export type DocBlock =
  | { type: 'p'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'steps'; items: DocStep[] }
  | { type: 'table'; table: DocTable }
  | { type: 'tip'; tone: 'info' | 'pro' | 'warn'; title: string; text: string }
  | { type: 'code'; caption?: string; code: string };

export interface DocSection {
  id: string;
  title: string;
  shortTitle: string;
  badge: string;
  summary: string;
  blocks: DocBlock[];
}

export const DOC_VERSION = 'Tween Studio User Manual · v2.0';

export const DOC_SECTIONS: DocSection[] = [
  {
    id: 'getting-started',
    title: '1. Getting Started & Workspace Overview',
    shortTitle: 'Getting Started',
    badge: 'Basics',
    summary:
      'Learn the five regions of the Tween Studio workspace, how canvas paper surfaces work, and how to install the app offline on mobile or desktop.',
    blocks: [
      {
        type: 'p',
        text: 'Tween Studio is a 2D animation workspace that combines classic frame-by-frame drawing with non-destructive object tweening, direct on-canvas Inverse Kinematics (IK) character rigging, lip-synced multi-track audio, and deterministic script choreography. Everything runs locally in your browser and saves automatically to IndexedDB.',
      },
      {
        type: 'h3',
        text: 'Workspace Layout',
      },
      {
        type: 'table',
        table: {
          headers: ['Region', 'Location', 'What It Controls'],
          rows: [
            ['Top Bar', 'Top edge', 'Project title & save indicator, Projects library, New project, Undo/Redo, Image & Video import, Canvas dimensions/paper, Theme toggle, Shortcuts, Help/Docs, Install App, and Export menu.'],
            ['Tool Rail', 'Left side', '14 drawing, shape, text, selection, and pan tools, plus Straight Ruler (U), Mirror Symmetry (Y), active color picker, base swatches, and recent colors.'],
            ['Stage & Context Bar', 'Center', 'Single-row context bar (brush size/opacity/preset, selection actions, Bezier curve controls, IK Rig controls, Objects/Raster toggle, Mirror, Snap, Grid, Guides, Onion Skin) above the interactive zoom/pan stage.'],
            ['Right Inspector', 'Right side (or Layers button on mobile)', 'Object Properties (color, alpha, X/Y/W/H/Rot, Z-order, stage align, pivot, Motion Tween with Easing & Arc) and the Layer Stack (opacity, parallax depth, blend modes, solo, lock, visibility, merge).'],
            ['Timeline Dock', 'Bottom edge', 'Playback transport (Play, Pause, Stop, Loop, Loop In/Out), FPS, Frame Hold, Frame Multi-Select, X-Sheet grid, frame thumbnails strip, audio waveform, and Studio Drawers.'],
          ],
        },
      },
      {
        type: 'h3',
        text: 'Installing Tween Studio Offline (Mobile & Desktop PWA)',
      },
      {
        type: 'steps',
        items: [
          {
            title: 'Tap Install App in the Top Bar',
            detail: 'Click or tap the Install / Install App button pinned next to Export. On Android Chrome, Edge, or Desktop, this triggers the native app installer immediately when supported.',
          },
          {
            title: 'iPhone / iPad (Safari)',
            detail: 'Tap Share in Safari’s toolbar, choose Add to Home Screen, and launch TweenStudio from your home screen for fullscreen offline operation.',
          },
          {
            title: 'Automatic Updates & Offline Saves',
            detail: 'All drawings, keyframes, custom assets, and audio tracks are stored locally on your device. When you reopen the app online after an update, new assets download automatically in the background.',
          },
          {
            title: 'Desktop Disk Save (Ctrl+S / Ctrl+O) & Native Windows/Mac Build',
            detail: 'Press Ctrl+S / Ctrl+O (or use Export -> Save Project File) to link and save directly to .tween.json files on disk. For native OS menus and bundled FFmpeg MP4 exports, build the standalone desktop app inside the desktop/ folder.',
          },
        ],
      },
      {
        type: 'tip',
        tone: 'info',
        title: 'Canvas Size & Paper Background',
        text: 'Click the dimension button (e.g. 960×540) in the Top Bar to switch presets (720p HD, 1080p Full HD, 9:16 Reels/Shorts, 1:1 Square, or custom pixel dimensions) and pick a stage surface: White, Cream, Dark Slate, or Checkerboard Transparency.',
      },
    ],
  },
  {
    id: 'drawing-tools',
    title: '2. Drawing, Vector Objects & Stage Precision',
    shortTitle: 'Drawing Tools',
    badge: 'Tools',
    summary:
      'Master Objects Mode vs Raster Mode, all six brush engines, Bezier Curve Pen, Fill bucket behavior, Mirror Symmetry, Ruler, Grids, and Smart Snap Guides.',
    blocks: [
      {
        type: 'h3',
        text: 'Objects Mode vs. Raster Mode (Crucial Concept)',
      },
      {
        type: 'p',
        text: 'Look at the green/gray toggle in the Stage Context Bar labeled "Objects: On" or "Raster Mode". This controls how every new stroke, shape, or fill is stored:',
      },
      {
        type: 'bullets',
        items: [
          'Objects: On (Default & Recommended) — Every pen stroke, line, rectangle, ellipse, Bezier curve, text block, speech bubble, and paint-bucket fill becomes an independent movable Scene Object. You can select, move, scale, rotate, recolor, reorder, group, and tween any object later without disturbing anything else on the layer.',
          'Raster Mode — Strokes and fills paint directly onto the layer’s flat pixel bitmap, like traditional ink-and-paint paper. Useful for textured pixel painting or when erasing across flattened art.',
        ],
      },
      {
        type: 'h3',
        text: 'Drawing & Creation Tools',
      },
      {
        type: 'table',
        table: {
          headers: ['Tool (Key)', 'How to Use It', 'Pro Tips'],
          rows: [
            ['Pen / Brush (B)', 'Draw freehand strokes with Round, Pencil, Soft, Chalk, Chisel, or Calligraphy presets.', 'Adjust Size (1–80 px), Opacity, Smoothing (0–100%), and stylus Pressure sensitivity in the top bar. Hold Shift + click/drag to draw a straight line segment.'],
            ['Bezier Curve Pen (C)', 'Click to drop anchor points; drag while clicking to pull smooth curve handles.', 'Click the green starting anchor (or Close Path) to close & fill a shape. Press Ctrl+Z or Backspace to undo the last anchor, Enter to finish, or Esc to cancel.'],
            ['B-Spline Smooth Curve (P)', 'CorelDRAW-style C² smooth curves—click to place floating control points that flow smoothly without kinks, ideal for faces, cheeks, hair, and organic shapes.', 'Hold Shift+Click (or toggle Next: Corner) for crisp clamped corners; Alt+Click or drag any node to reshape live; press Ctrl+Z (or Backspace) while drawing to undo the last node placed.'],
            ['Eraser (E)', 'Erases both raster pixels and overlapping parts of Scene Objects cleanly.', 'Automatically trims object bounding boxes when strokes are partially or fully erased.'],
            ['Line (L), Rect (R), Ellipse (O)', 'Drag on the canvas to create crisp geometric shapes.', 'Hold Shift while dragging to lock horizontal/vertical angles, squares, or perfect circles. Toggle Fill in the context bar for solid shapes.'],
            ['Paint Bucket (G)', 'Flood-fills enclosed areas with the active color and pen opacity.', 'In Objects Mode, fills are created as standalone Fill objects placed neatly beneath outline strokes so black line-art stays crisp!'],
            ['Text (T) & Speech Bubble (Q)', 'Click anywhere on the stage to open the live preview dialog.', 'Choose font family, size, bold/italic, alignment, or Speech / Thought / Shout Burst / Caption Box styles with 4 tail positions.'],
            ['Eyedropper (I) & Hand (H)', 'Sample any pixel color on the stage, or drag to pan the canvas.', 'Press and drag the mouse wheel down anywhere on the stage (Corel style), hold Spacebar, or pinch with two fingers on touchscreens to pan & zoom simultaneously.'],
          ],
        },
      },
      {
        type: 'h3',
        text: 'Precision Guides: Mirror, Snap, Grid & Ruler',
      },
      {
        type: 'bullets',
        items: [
          'Mirror Symmetry (Y): Reflects pen, eraser, curve, B-Spline, shape, and fill actions symmetrically across the mirror line. Drag the violet center handle anywhere on the canvas to reposition the line (hold Shift to lock horizontal/vertical movement), drag the rotate knob to tilt it (Shift snaps to exact horizontal, vertical, and 45°), or double-click the center handle to re-center.',
          'Smart Snap Guides: Displays magenta alignment guides when dragging objects near the stage center, stage edges, or centers/edges of sibling objects. Hold Alt while dragging to bypass snapping temporarily.',
          'Grid Cycle & Safe Guides: Toggle Studio Grid (40px minor / 160px major lines), Rule of Thirds overlay, or TV/Social Title-Safe & Center Crosshair overlays.',
          'Straight Ruler Guide (U): Places a crisp straight line horizontally across the canvas by default. Drag its center crosshair to reposition it or drag either end knob to rotate it (hold Shift to snap horizontal, vertical, or 45°); pen and eraser strokes near the line snap straight along it.',
        ],
      },
    ],
  },
  {
    id: 'selection-layers',
    title: '3. Selection, Transforms & Layer Compositing',
    shortTitle: 'Selection & Layers',
    badge: 'Editing',
    summary:
      'Lift objects or raster regions with Select, Lasso, or Marquee; adjust pivots, Z-order, stroke thickness, and layer blend modes.',
    blocks: [
      {
        type: 'h3',
        text: 'Selecting, Lifting & Grouping Objects',
      },
      {
        type: 'bullets',
        items: [
          'Select Tool (V): Click any object to lift it into a live transform box, or drag across empty space to draw a selection marquee box around multiple objects.',
          'Shift + Click Multi-Select: Hold Shift and click additional objects on the same layer to combine them into a temporary group.',
          'Lasso (S) & Marquee (M): Draw a freehand lasso or rectangle. In Objects Mode, any objects touching the region are selected; on raster layers, color-connected pixels inside the shape are lifted cleanly.',
          'Group / Ungroup: Press Ctrl/Cmd + G to turn a multi-selection into a permanent group (or Ctrl/Cmd + Shift + G to ungroup).',
        ],
      },
      {
        type: 'h3',
        text: 'Transform Handles, Pivot & Object Properties',
      },
      {
        type: 'p',
        text: 'When an object is selected, the top context bar and the Right Inspector display fast editing controls:',
      },
      {
        type: 'bullets',
        items: [
          'Scale & Rotate Handles: Drag corner handles to resize (hold Shift to preserve aspect ratio), or drag the top rotation stem (hold Shift to snap to 15° increments).',
          'Set Pivot: Click Set Pivot in the inspector and click anywhere on the stage to move the rotation center (e.g., to a shoulder, elbow, or wheel axle) before tweening.',
          'Recolor, +Bold / -Thin & Align: Recolor vectors/text/shapes cleanly, thicken or thin line weights by ±1px, flip horizontally/vertically, reorder Z-depth (Back / Backward / Forward / Front), or align edges/centers directly to the stage.',
        ],
      },
      {
        type: 'h3',
        text: 'Layers Stack, Blend Modes & Parallax Depth',
      },
      {
        type: 'table',
        table: {
          headers: ['Control', 'Description'],
          rows: [
            ['+ / +All / Sel / Trash', 'Add a layer to the current frame only, add a matching layer across every frame, enter multi-layer select (to group layers), or delete the active layer.'],
            ['Opacity % & All', 'Adjust layer transparency from 0–100%. Click All to apply that layer’s opacity across all frames at once.'],
            ['Depth % (Parallax)', 'Controls how much the Camera responds to this layer: 0% stays locked (sky/UI), 100% moves normally, and 130–200% moves faster for foreground depth.'],
            ['Blend Mode', 'Composite layers using Normal, Multiply, Screen, Overlay, Darken, or Lighten.'],
            ['Solo (S) & Lock', 'Hover a layer (always visible on mobile) and tap S to isolate only that layer while editing, or tap the Lock icon to protect it across all frames.'],
            ['Duplicate / Merge Down', 'Clone the active layer with all its objects, or flatten the active layer cleanly into the layer beneath it.'],
          ],
        },
      },
    ],
  },
  {
    id: 'timeline-onion',
    title: '4. Timeline, Frame Holds, Onion Skin & X-Sheet',
    shortTitle: 'Timeline & Onion',
    badge: 'Animation',
    summary:
      'Control timing with frame holds, custom playback loop ranges, multi-frame bulk actions, Onion Skinning, and the Exposure Sheet.',
    blocks: [
      {
        type: 'h3',
        text: 'Playback & Timing Controls',
      },
      {
        type: 'bullets',
        items: [
          'Transport Bar: Play/Stop (Shift + Space), Pause-in-place, Step Previous/Next frame (← / → or , / .), Loop toggle, and FPS stepper (1–60 FPS).',
          'Frame Hold (×N): Each frame defaults to 1 tick, or you can increase Hold (e.g., ×2 for animating on twos, ×4 for pauses) without duplicating heavy bitmap data.',
          'Playback Loop Range ([ In / ] Out): Click [ to set a loop start frame and ] to set a loop end frame so you can preview one action cycle repeatedly; click × to clear.',
        ],
      },
      {
        type: 'h3',
        text: 'Onion Skinning',
      },
      {
        type: 'p',
        text: 'Click Onion (or press K) in the Stage Context Bar to view translucent ghosts of neighboring frames—previous frames tint warm red/orange and upcoming frames tint cool blue. Click the sliders icon next to Onion to set neighbor range (1–4 frames) and ghost opacity (5–80%).',
      },
      {
        type: 'h3',
        text: 'Frame Management, Multi-Select & X-Sheet',
      },
      {
        type: 'bullets',
        items: [
          'Frame Context Menu: Tap the currently active frame thumbnail (or right-click any frame) to Insert Blank, Duplicate, Copy Layers to Next, Swap Left/Right, Clear Frame Art, or Delete.',
          'Select Multi Frames: Enter multi-frame selection mode to apply Hold (×N) in bulk, Duplicate selected ranges, Reverse frame order (great for ping-pong bounces!), or Delete multiple frames at once.',
          'X-Sheet (Exposure Sheet): Toggle X-Sheet on the timeline bar to inspect a per-layer, per-frame cell grid showing which layers contain artwork on each frame and jump straight to any cell.',
        ],
      },
    ],
  },
  {
    id: 'tweening-camera-fx',
    title: '5. Motion Tweening, Easing Curves, Camera & FX',
    shortTitle: 'Tweens & Camera',
    badge: 'Motion',
    summary:
      'Animate objects automatically with easing curves and Bezier motion arcs, build Loop Tweens, keyframe camera moves, and apply non-destructive frame filters.',
    blocks: [
      {
        type: 'h3',
        text: 'Object Motion Tweening & Curved Arcs',
      },
      {
        type: 'steps',
        items: [
          {
            title: 'Place & Transform Your Object',
            detail: 'With an object selected on the stage, move, scale, rotate, or change its opacity to the target end state (or set a custom Pivot first).',
          },
          {
            title: 'Optional: Enable Curved Motion Arc',
            detail: 'Click Arc (either in the top context bar or inside the Inspector’s Tween Motion card) to reveal a live quadratic Bezier midpoint handle on the stage. Drag the amber handle to make the object arc, swoop, or bounce along a curved path instead of a straight line.',
          },
          {
            title: 'Choose Easing & Frame Count',
            detail: 'Pick Linear, Ease In-Out, Ease In, Ease Out, Overshoot, Bounce, Elastic, or Custom Curve (adjusting P1/P2 Bezier control sliders with live SVG preview), set the frame count, and click Tween.',
          },
        ],
      },
      {
        type: 'h3',
        text: 'Loop Tween Drawer (Quick Region Animation)',
      },
      {
        type: 'p',
        text: 'Open the Loop Tween drawer from the bottom studio bar to pick any rectangular region on the active layer and auto-generate N interpolated frames with X/Y travel, rotation degrees, scale %, and opacity fade—even for raster artwork.',
      },
      {
        type: 'h3',
        text: 'Camera Keyframes & Parallax',
      },
      {
        type: 'p',
        text: 'Open the Camera drawer to keyframe pan (X, Y), zoom (0.3×–4×), and easing per frame. Toggle Pick on Stage to drag the camera focus directly over the canvas. Combine Camera keys with per-layer Depth % in the Layer Stack for 2.5D parallax background scrolling.',
      },
      {
        type: 'h3',
        text: 'Non-Destructive Frame FX',
      },
      {
        type: 'p',
        text: 'Open Frame FX to adjust Opacity, Brightness, Contrast, Saturation, Hue Shift, Blur, Rotate Frame, Zoom Frame, Flip H/V, and Invert per frame or across all frames via Apply to All Frames—your original strokes remain untouched.',
      },
    ],
  },
  {
    id: 'characters-ik-script',
    title: '6. Character Studio, On-Canvas IK, Templates & Scripts',
    shortTitle: 'Characters & Scripts',
    badge: 'Studio',
    summary:
      'Customize cel-shaded characters, pose directly on canvas with IK pins, insert 38 studio templates, and compile JSON scripts into multi-shot animations.',
    blocks: [
      {
        type: 'h3',
        text: 'Character Studio (Cel-Shaded 2D Rig)',
      },
      {
        type: 'bullets',
        items: [
          'Pose Tab: Switch between Side and Front views, pick preset poses (Stand, Walk, Run, Wave, Sit, Jump, Crouch, Think, Shock, Read), set Eyes, Mouth, Brow Angle, Props/Emotes (book, coffee mug, radio, speech bubble, !, ?, heart, sweat, Zzz, music notes), and save custom poses.',
          'Look Tab: Switch instantly between 4 one-click studio presets (Alex, Maya, Leo, Sam) or customize Skin, Hair, Shirt, Pants, Shoes, Glasses, Hairstyle (Tuft, Short Crop, Bald/None), Height, Build Width, Belly, Head Scale, Limb Lengths, Chin, and Nose. Click Save to Assets to store your character in your Cast Library.',
          'Animate Tab: Build Walk/Run cycles across the stage from Start X to End X, or set Key A and Key B poses to tween smoothly between expressions and body positions.',
        ],
      },
      {
        type: 'h3',
        text: 'Direct On-Canvas IK Rigging (Stick Rig & Character Studio)',
      },
      {
        type: 'steps',
        items: [
          {
            title: 'Activate IK Pose',
            detail: 'In either Stick Rig or Character Studio, click Pose Directly on Canvas (IK) / IK Pose.',
          },
          {
            title: 'Drag Joint Pins Directly on Stage',
            detail: 'Drag the colored joint pins (hands, elbows, feet, knees, hip, head) directly on your canvas—two-bone Inverse Kinematics automatically bends knees and elbows naturally.',
          },
          {
            title: 'Stamp Across Frames',
            detail: 'Use Stamp Frame, Stamp + Next (stamps and advances to the next frame for rapid pose-to-pose animation!), or enable Auto-Stamp to stamp automatically whenever you release a joint pin.',
          },
        ],
      },
      {
        type: 'h3',
        text: 'Templates Library (38 Ready-Made Animations)',
      },
      {
        type: 'p',
        text: 'Open Templates from the bottom bar and browse 5 categories: Characters (walk, run, dialogue, wave, parkour jump, dance groove, eureka, martial kick, duo), Buildings & Scenes (sunset windmill, evening café, sci-fi bridge, night room, city, forest), Vehicles (bullet train, sailboat, rocket, car), FX & Motion (impact burst, rainstorm lightning, bouncing ball, fireworks), and Stick & Faces (expressions, eyes, sculpted hands). Insert after the current frame, replace the timeline, or insert only the subject layer cleanly.',
      },
      {
        type: 'h3',
        text: 'Script-to-Animation Studio (Deterministic Choreography)',
      },
      {
        type: 'p',
        text: 'Write or click-to-insert JSON scene scripts that compile into synchronized multi-frame character animations with automatic walking cycles, prop pickups, dialogue bubbles, emotes, and timing.',
      },
      {
        type: 'table',
        table: {
          headers: ['Action Verb (`do`)', 'Key Parameters & Behavior'],
          rows: [
            ['enter / walk / exit', 'to: "door" | "table" | "chair" | "center" | "window" | X coordinate; optional speed, step.'],
            ['turn', 'to: "front" | "side" | "left" | "right" — rotates view cleanly.'],
            ['say', 'text, emotion ("happy" | "sad" | "angry" | "shocked" | "cool"), gesture ("hands" | "point" | "shrug"), sec.'],
            ['sit / stand', 'Transitions smoothly into seated chair pose or stands up.'],
            ['pickbook / read', 'Picks up book prop and reads with page-flip animation for `sec` seconds and `pages` flips.'],
            ['radio / prop / hideprop', 'Toggles radio on/off, attaches prop overlays (mug, notes, book), or hides props.'],
            ['pose / mood / emote / wait', 'Sets named pose, facial mood (eyes, mouth, brow), floating emote (exclaim, question, heart, sweat, zzz, notes, bubble), or pause duration.'],
          ],
        },
      },
      {
        type: 'code',
        caption: 'Example Script Snippet',
        code: `{
  "fps": 12,
  "background": "nightroom",
  "actions": [
    { "do": "enter", "to": "table" },
    { "do": "turn", "to": "front" },
    { "do": "say", "text": "Let's animate!", "emotion": "happy", "gesture": "hands" },
    { "do": "emote", "kind": "exclaim", "sec": 1 }
  ]
}`,
      },
    ],
  },
  {
    id: 'audio-lipsync-sfx',
    title: '7. Soundtracks, Multi-Audio Mixer, Lip Sync & SFX',
    shortTitle: 'Audio & Lip Sync',
    badge: 'Sound',
    summary:
      'Sync animations to music and voiceovers, scrub audio frame-by-frame, record mic voiceovers live, auto-generate lip-sync mouths, and drop synthesized cartoon SFX.',
    blocks: [
      {
        type: 'h3',
        text: 'Main Soundtrack & Frame Scrubbing',
      },
      {
        type: 'bullets',
        items: [
          'Sound Drawer: Load any MP3, WAV, OGG, or M4A soundtrack, set Volume (0–100%), Start on Frame, and Skip Start (seconds) trim.',
          'Audio Waveform & Scrubbing: Once loaded, a live waveform bar appears along the bottom timeline. Scrub across frames with ← / → or click the waveform to audition exact audio slices; toggle Scrub Sound on/off anytime.',
        ],
      },
      {
        type: 'h3',
        text: 'Multi-Audio Mixer & Live Mic Recording',
      },
      {
        type: 'bullets',
        items: [
          'Audio Mixer Drawer: Layer unlimited secondary tracks (voiceovers, background music, sound effects), each with independent Volume %, Timeline Offset (seconds), Trim In, and Trim Out.',
          'Mic Rec: Click Mic Rec on the timeline bar to record live voice acting directly into a new synced audio track while your animation plays back.',
        ],
      },
      {
        type: 'h3',
        text: 'Auto Lip-Sync & Built-In Cartoon SFX',
      },
      {
        type: 'bullets',
        items: [
          'Lip Sync Drawer: Automatically analyzes your loaded soundtrack’s amplitude and spectral bands to generate frame-accurate cartoon mouth visemes (closed, M/B/P, E, A, O, F/V). Click Pick Mouth Position to tap where the mouth sits on stage, set Mouth Size, and choose Current Layer or dedicated Lip Sync Layer.',
          'Cartoon SFX Library (SFX Drawer): Preview and drop 8 studio-synthesized sound effects (Bubble Pop, Fast Whoosh, Cartoon Boing, Soft Footstep, Wood Knock, Magic Chime, Cartoon Zap, Twinkle Sparkle) directly onto the current frame.',
        ],
      },
    ],
  },
  {
    id: 'assets-storage-export',
    title: '8. My Assets, Auto-Save, Video Import & Exporting',
    shortTitle: 'Assets & Export',
    badge: 'Output',
    summary:
      'Reuse saved characters and objects across projects, back up your browser library, import video reference frames safely, and export PNG, GIF, MP4, WebM, ZIP, or Sprite Sheets.',
    blocks: [
      {
        type: 'h3',
        text: 'My Assets & Cast Library',
      },
      {
        type: 'p',
        text: 'Select any drawing or group on stage and click Save Asset (or save a custom rig from Character Studio). Open the Assets drawer in any project to filter, search, insert saved props onto the active frame, or load saved character rigs back into Character Studio.',
      },
      {
        type: 'h3',
        text: 'Auto-Save, Recovery & Backups',
      },
      {
        type: 'bullets',
        items: [
          'Automatic Local Storage: Projects, layers, objects, and audio tracks save automatically to IndexedDB (indicated by the green/amber/red status dot beside the project name) and flush automatically if you minimize or switch apps.',
          'Full Library Backup: Open Projects → Back up all to download a complete archive JSON of all saved projects, or Export → Save Project File (.json) for a single shareable project file.',
        ],
      },
      {
        type: 'h3',
        text: 'Importing Images & Video Reference',
      },
      {
        type: 'p',
        text: 'Use Image in the Top Bar to import single images (as movable objects) or multi-image sequences onto consecutive frames. Use Video to import MP4/WebM clips—the Video Import modal automatically enforces a safe RAM frame budget, lets you pick Start time, Duration, Sample FPS, and optionally extracts the video’s audio onto your soundtrack.',
      },
      {
        type: 'h3',
        text: 'Export Formats',
      },
      {
        type: 'table',
        table: {
          headers: ['Format', 'Best For'],
          rows: [
            ['Current Frame (.png)', 'High-resolution single still image (supports transparent background if Checkerboard paper is selected).'],
            ['Animated GIF (.gif)', 'Looping web stickers, social clips, and quick shares with frame holds preserved.'],
            ['Video MP4 + Audio (.mp4)', 'Ready-to-post video for YouTube, Instagram, TikTok, and messaging apps with mixed soundtrack + extra tracks.'],
            ['Video WebM + Audio (.webm)', 'High-efficiency browser/web video with mixed multi-track audio.'],
            ['PNG Sequence (.zip)', 'Lossless frame-by-frame archive for compositing in After Effects, Premiere, DaVinci Resolve, or Blender.'],
            ['Sprite Sheet Grid (.png)', 'Game development sprite atlases for Unity, Godot, Phaser, or CSS sprite animations.'],
          ],
        },
      },
    ],
  },
  {
    id: 'shortcuts-troubleshooting',
    title: '9. Complete Shortcuts & Troubleshooting',
    shortTitle: 'Shortcuts & FAQ',
    badge: 'Reference',
    summary:
      'Every keyboard shortcut in one place, plus quick answers for common animation, export, mobile touch, and offline questions.',
    blocks: [
      {
        type: 'h3',
        text: 'Keyboard Shortcuts Reference',
      },
      {
        type: 'table',
        table: {
          headers: ['Shortcut', 'Action'],
          rows: [
            ['V / S / M', 'Select/Transform, Lasso Select, Marquee Box'],
            ['B / C / P / E', 'Pen Brush, Bezier Curve Pen, B-Spline Curve, Eraser'],
            ['L / R / O / T / Q', 'Line, Rectangle, Ellipse, Text, Speech Bubble'],
            ['G / I / H', 'Paint Bucket, Eyedropper, Pan Hand'],
            ['U / Y / K', 'Straight Ruler Guide, Mirror Symmetry, Onion Skin'],
            ['[ / ]', 'Decrease / Increase Brush or Eraser Size'],
            ['Shift + Click (Select)', 'Add object to multi-selection'],
            ['Shift + Drag', 'Lock axis / H / V / 45° snap (Line, Mirror, Ruler, Rotate)'],
            ['Arrow Keys (Object Selected)', 'Nudge selected object 2px (Shift: 10px, Alt: 1px)'],
            ['Double-Click (Drawing)', 'Finish stroke & drop active drawing tool to Select'],
            ['Ctrl/Cmd + Space', 'Drop active tool to Select / Resume previous tool'],
            ['Shift + Space', 'Play / Stop animation'],
            ['Backspace (Curve / B-Spline)', 'Remove last anchor or control point'],
            ['Enter / Esc', 'Commit Curve or Float Selection / Cancel active mode'],
            ['Ctrl/Cmd + G / Shift+G', 'Group / Ungroup selected objects'],
            ['Ctrl/Cmd + C / V / D', 'Copy / Paste / Duplicate selection'],
            ['Ctrl/Cmd + Z / Y', 'Undo / Redo (40-step history)'],
            ['← / → or , / .', 'Previous / Next Frame (when no object selected)'],
            ['Home / End', 'Jump directly to First / Last Frame'],
            ['N', 'Insert New Blank Frame'],
            ['Space + Drag / Middle-Drag', 'Pan canvas anytime (press wheel down like Corel)'],
            ['Mouse Wheel (Canvas / Menus)', 'Zoom stage · Scroll frames, menus & modals smoothly'],
            ['Ctrl/Cmd + 0', 'Fit stage to viewport'],
            ['?', 'Open Keyboard Shortcuts dialog'],
          ],
        },
      },
      {
        type: 'h3',
        text: 'Frequently Asked Questions',
      },
      {
        type: 'bullets',
        items: [
          'Why didn’t my stroke select when I clicked it? Make sure "Objects: On" was active when you drew it. If it was drawn in Raster Mode, use Lasso (S) or Marquee (M) to lift pixels into a movable selection.',
          'Why won’t MP4 export work in an older browser? Some browsers only support WebM recording via MediaRecorder. If MP4 isn’t supported on your device, export as WebM, Animated GIF, or PNG Sequence ZIP.',
          'How do I avoid losing work on mobile or between devices? Tween Studio auto-saves to IndexedDB on your current browser/device. Use Projects → Back up all (or Save Project File .json) whenever moving a project between devices or clearing browser data.',
        ],
      },
    ],
  },
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildDocumentationMarkdown(): string {
  const lines: string[] = [
    '# Tween Studio — Complete User Manual & Documentation',
    '',
    `> ${DOC_VERSION}`,
    '',
    '## Table of Contents',
    '',
    ...DOC_SECTIONS.map((s) => `- [${s.title}](#${s.id})`),
    '',
  ];

  for (const sec of DOC_SECTIONS) {
    lines.push(`---`, '', `<a id="${sec.id}"></a>`, `## ${sec.title}`, '', `*${sec.summary}*`, '');
    for (const b of sec.blocks) {
      if (b.type === 'p') {
        lines.push(b.text, '');
      } else if (b.type === 'h3') {
        lines.push(`### ${b.text}`, '');
      } else if (b.type === 'bullets') {
        b.items.forEach((it) => lines.push(`- ${it}`));
        lines.push('');
      } else if (b.type === 'steps') {
        b.items.forEach((st, i) => lines.push(`${i + 1}. **${st.title}**: ${st.detail}`));
        lines.push('');
      } else if (b.type === 'table') {
        lines.push(`| ${b.table.headers.join(' | ')} |`);
        lines.push(`| ${b.table.headers.map(() => '---').join(' | ')} |`);
        for (const row of b.table.rows) {
          lines.push(`| ${row.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`);
        }
        lines.push('');
      } else if (b.type === 'tip') {
        lines.push(`> **${b.title}:** ${b.text}`, '');
      } else if (b.type === 'code') {
        if (b.caption) lines.push(`**${b.caption}:**`, '');
        lines.push('```json', b.code, '```', '');
      }
    }
  }

  return lines.join('\n');
}

export function buildDocumentationHtml(): string {
  const navLinks = DOC_SECTIONS.map(
    (s) => `<li><a href="#${s.id}"><span>${escapeHtml(s.shortTitle)}</span><small>${escapeHtml(s.badge)}</small></a></li>`,
  ).join('\n');

  const bodySections = DOC_SECTIONS.map((sec) => {
    const blocksHtml = sec.blocks
      .map((b) => {
        if (b.type === 'p') return `<p>${escapeHtml(b.text)}</p>`;
        if (b.type === 'h3') return `<h3>${escapeHtml(b.text)}</h3>`;
        if (b.type === 'bullets') {
          return `<ul>${b.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>`;
        }
        if (b.type === 'steps') {
          return `<ol class="steps">${b.items
            .map((st) => `<li><strong>${escapeHtml(st.title)}</strong><span>${escapeHtml(st.detail)}</span></li>`)
            .join('')}</ol>`;
        }
        if (b.type === 'table') {
          const th = b.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
          const trs = b.table.rows
            .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
            .join('');
          return `<div class="tbl-wrap"><table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table></div>`;
        }
        if (b.type === 'tip') {
          return `<div class="tip tip-${b.tone}"><strong>${escapeHtml(b.title)}</strong><p>${escapeHtml(b.text)}</p></div>`;
        }
        return `${b.caption ? `<div class="code-cap">${escapeHtml(b.caption)}</div>` : ''}<pre><code>${escapeHtml(b.code)}</code></pre>`;
      })
      .join('\n');

    return `<section id="${sec.id}">
      <div class="sec-head">
        <span class="badge">${escapeHtml(sec.badge)}</span>
        <h2>${escapeHtml(sec.title)}</h2>
      </div>
      <p class="summary">${escapeHtml(sec.summary)}</p>
      ${blocksHtml}
    </section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tween Studio — Complete User Manual & Documentation</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #475569;
      --accent: #e8472f;
      --code-bg: #0f172a;
      --code-fg: #f8fafc;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111318;
        --surface: #1c1e24;
        --border: #2a2e38;
        --text: #f1f5f9;
        --muted: #94a3b8;
        --code-bg: #0b0d11;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.65;
    }
    .layout {
      max-width: 1120px;
      margin: 0 auto;
      padding: 24px 16px 64px;
      display: grid;
      grid-template-columns: 260px minmax(0, 1fr);
      gap: 24px;
    }
    @media (max-width: 820px) {
      .layout { grid-template-columns: 1fr; }
      aside { position: static !important; }
    }
    header.hero {
      background: linear-gradient(135deg, #1c1e24, #282c36);
      color: #fff;
      padding: 28px 20px;
      border-bottom: 3px solid var(--accent);
    }
    .hero-inner {
      max-width: 1120px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .hero h1 { margin: 0 0 6px; font-size: 1.65rem; }
    .hero p { margin: 0; color: #cbd5e1; font-size: 0.95rem; }
    .print-btn {
      background: var(--accent);
      color: #fff;
      border: 0;
      padding: 10px 16px;
      border-radius: 10px;
      font-weight: 700;
      cursor: pointer;
    }
    aside {
      position: sticky;
      top: 16px;
      align-self: start;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
    }
    aside h4 { margin: 0 0 10px; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
    aside ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    aside a {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 7px 10px;
      border-radius: 8px;
      text-decoration: none;
      color: var(--text);
      font-size: 0.88rem;
      font-weight: 600;
    }
    aside a:hover { background: rgba(232, 71, 47, 0.12); color: var(--accent); }
    aside small { font-size: 0.72rem; color: var(--muted); font-weight: 500; }
    main { display: grid; gap: 22px; }
    section {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 22px;
    }
    .sec-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .badge {
      background: rgba(232, 71, 47, 0.14);
      color: var(--accent);
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
    }
    h2 { margin: 0; font-size: 1.25rem; }
    h3 { margin: 18px 0 8px; font-size: 1rem; color: var(--text); }
    .summary { color: var(--muted); margin: 8px 0 14px; font-size: 0.94rem; }
    p { margin: 0 0 12px; font-size: 0.94rem; }
    ul { margin: 0 0 14px; padding-left: 20px; }
    li { margin-bottom: 6px; font-size: 0.92rem; }
    ol.steps { margin: 0 0 14px; padding-left: 20px; }
    ol.steps li strong { display: block; }
    ol.steps li span { color: var(--muted); font-size: 0.9rem; }
    .tbl-wrap { overflow-x: auto; margin: 10px 0 14px; border: 1px solid var(--border); border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { background: rgba(148, 163, 184, 0.12); font-weight: 700; }
    tr:last-child td { border-bottom: 0; }
    .tip {
      border-left: 4px solid var(--accent);
      background: rgba(232, 71, 47, 0.08);
      padding: 12px 14px;
      border-radius: 0 10px 10px 0;
      margin: 12px 0;
    }
    .tip strong { display: block; margin-bottom: 4px; font-size: 0.9rem; }
    .tip p { margin: 0; font-size: 0.88rem; }
    .code-cap { font-size: 0.8rem; font-weight: 700; color: var(--muted); margin-bottom: 4px; }
    pre {
      margin: 0 0 12px;
      padding: 14px;
      border-radius: 10px;
      background: var(--code-bg);
      color: var(--code-fg);
      overflow-x: auto;
      font-size: 0.84rem;
    }
    @media print {
      header.hero { background: #fff; color: #000; border-bottom: 2px solid #000; }
      .hero p { color: #333; }
      .print-btn, aside { display: none; }
      .layout { display: block; padding: 12px 0; }
      section { break-inside: avoid; border-color: #cbd5e1; margin-bottom: 14px; }
    }
  </style>
</head>
<body>
  <header class="hero">
    <div class="hero-inner">
      <div>
        <h1>Tween Studio — Complete User Manual</h1>
        <p>${escapeHtml(DOC_VERSION)} · Offline-ready 2D Frame, Tween, IK Rig &amp; Audio Animation Guide</p>
      </div>
      <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
    </div>
  </header>
  <div class="layout">
    <aside>
      <h4>Contents</h4>
      <ul>${navLinks}</ul>
    </aside>
    <main>${bodySections}</main>
  </div>
</body>
</html>`;
}
