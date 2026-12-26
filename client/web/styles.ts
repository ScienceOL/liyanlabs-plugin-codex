export const styles = `
.codex-plugin-root{container-type:inline-size;color-scheme:light;display:flex;flex-direction:column;height:100%;min-height:0;min-width:0;background:var(--background,#fafafa);color:var(--foreground,#171717);font-size:13px;--cx-surface:var(--card,#ffffff);--cx-surface-subtle:var(--accent,#f4f4f5);--cx-border:var(--border,rgba(0,0,0,0.1));--cx-muted:var(--muted-foreground,#71717a);--cx-scroll-thumb:rgba(115,115,115,0.22);--cx-scroll-thumb-active:rgba(115,115,115,0.38);--cx-scroll-thumb-hover:rgba(115,115,115,0.58);--cx-ok-bg:#edf9f1;--cx-ok-fg:#15693a;--cx-ok-bd:#a9d9b9;--cx-busy-bg:#eef5ff;--cx-busy-fg:#1d4ed8;--cx-busy-bd:#9ec5fe;--cx-warn-bg:#fef7e6;--cx-warn-fg:#8a5a08;--cx-warn-bd:#ebd08e;--cx-err-bg:#fef2f2;--cx-err-fg:#b91c1c;--cx-err-bd:#f3b5b5}
.codex-plugin-root[data-theme="dark"],.dark .codex-plugin-root{color-scheme:dark;--cx-surface:var(--card,#141417);--cx-surface-subtle:var(--accent,#1e1e23);--cx-border:var(--border,rgba(255,255,255,0.1));--cx-muted:var(--muted-foreground,#a1a1aa);--cx-scroll-thumb:rgba(255,255,255,0.16);--cx-scroll-thumb-active:rgba(255,255,255,0.28);--cx-scroll-thumb-hover:rgba(255,255,255,0.46);--cx-ok-bg:#0f261a;--cx-ok-fg:#8ee0ad;--cx-ok-bd:#1e5134;--cx-busy-bg:#11223d;--cx-busy-fg:#93c5fd;--cx-busy-bd:#1e40af;--cx-warn-bg:#29200e;--cx-warn-fg:#f1cf7a;--cx-warn-bd:#594417;--cx-err-bg:#2c1214;--cx-err-fg:#fca5a5;--cx-err-bd:#632125}
.codex-plugin-root *{box-sizing:border-box}
.codex-plugin-root h2,.codex-plugin-root h3,.codex-plugin-root h4,.codex-plugin-root p{margin:0}
.codex-plugin-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}
.codex-plugin-muted{color:var(--cx-muted)}
.codex-plugin-topbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:10px 14px;border-bottom:1px solid var(--cx-border);background:var(--cx-surface);flex-shrink:0}
.codex-plugin-brand{display:flex;align-items:center;gap:8px;margin-right:4px}
.codex-plugin-brand h2{font-size:15px;font-weight:600;letter-spacing:-0.01em}
.codex-plugin-controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px;flex:1;min-width:0}
.codex-plugin-topbar-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-left:auto}
.codex-plugin-quota-pill{appearance:none;border:1px solid var(--cx-border);background:var(--cx-surface-subtle);color:inherit;border-radius:999px;padding:4px 10px;font-size:12px;display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-variant-numeric:tabular-nums}
.codex-plugin-quota-pill:hover{border-color:var(--ring,#71717a)}
.codex-plugin-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--cx-border);border-radius:999px;padding:1px 8px;font-size:11px;line-height:1.5;white-space:nowrap;background:var(--cx-surface-subtle);color:var(--cx-muted)}
.codex-plugin-chip[data-tone="ok"]{background:var(--cx-ok-bg);color:var(--cx-ok-fg);border-color:var(--cx-ok-bd)}
.codex-plugin-chip[data-tone="busy"]{background:var(--cx-busy-bg);color:var(--cx-busy-fg);border-color:var(--cx-busy-bd)}
.codex-plugin-chip[data-tone="warn"]{background:var(--cx-warn-bg);color:var(--cx-warn-fg);border-color:var(--cx-warn-bd)}
.codex-plugin-chip[data-tone="error"]{background:var(--cx-err-bg);color:var(--cx-err-fg);border-color:var(--cx-err-bd)}
.codex-plugin-banner{padding:8px 14px;border-bottom:1px solid var(--cx-border);font-size:12px;display:flex;align-items:center;gap:8px}
.codex-plugin-banner[data-tone="error"]{background:var(--cx-err-bg);color:var(--cx-err-fg)}
.codex-plugin-banner[data-tone="warn"]{background:var(--cx-warn-bg);color:var(--cx-warn-fg)}
.codex-plugin-body{flex:1;min-height:0;display:grid;grid-template-columns:280px minmax(0,1fr);overflow:hidden}
.codex-plugin-body[data-usage-open="true"]{grid-template-columns:260px minmax(0,1fr) 310px}
.codex-plugin-rail{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--cx-border);background:var(--cx-surface)}
.codex-plugin-rail-controls{padding:10px;border-bottom:1px solid var(--cx-border);display:grid;gap:8px}
.codex-plugin-filter-row{display:flex;gap:6px;align-items:center}
.codex-plugin-pill-btn{appearance:none;border:1px solid var(--cx-border);background:transparent;color:var(--cx-muted);border-radius:6px;padding:4px 9px;font-size:12px;cursor:pointer;flex:1}
.codex-plugin-pill-btn[aria-pressed="true"]{background:var(--cx-surface-subtle);color:var(--foreground,inherit);font-weight:600;border-color:var(--ring,#71717a)}
.codex-plugin-rail-list{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:8px;display:grid;gap:6px;align-content:start}
.codex-plugin-thread-card{border:1px solid var(--cx-border);border-radius:8px;padding:9px 10px;background:var(--background,transparent);display:grid;gap:5px;transition:border-color 120ms ease,background-color 120ms ease}
.codex-plugin-thread-card[data-selected="true"]{border-color:var(--ring,#52525b);background:var(--cx-surface-subtle)}
.codex-plugin-thread-select{appearance:none;border:0;background:transparent;color:inherit;text-align:left;padding:0;cursor:pointer;display:grid;gap:4px;width:100%}
.codex-plugin-thread-title{font-weight:600;font-size:13px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.codex-plugin-thread-preview{font-size:12px;color:var(--cx-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.4}
.codex-plugin-thread-meta{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;font-size:11px;color:var(--cx-muted)}
.codex-plugin-thread-actions{display:flex;flex-wrap:wrap;gap:4px;padding-top:4px;border-top:1px solid var(--cx-border)}
.codex-plugin-rename-row{display:flex;gap:4px;align-items:center}
.codex-plugin-main{display:flex;flex-direction:column;min-height:0;min-width:0;background:var(--background,#fafafa)}
.codex-plugin-main-header{padding:10px 14px;border-bottom:1px solid var(--cx-border);background:var(--cx-surface);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.codex-plugin-main-title{display:grid;gap:2px;min-width:0}
.codex-plugin-main-title h3{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.codex-plugin-timeline{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:14px;display:grid;gap:12px;align-content:start}
.codex-plugin-turn{display:grid;gap:8px}
.codex-plugin-turn-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:11px;color:var(--cx-muted)}
.codex-plugin-bubble{border:1px solid var(--cx-border);border-radius:10px;padding:10px 12px;background:var(--cx-surface);display:grid;gap:6px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}
.codex-plugin-bubble[data-role="user"]{background:var(--cx-surface-subtle);margin-left:auto;max-width:88%}
.codex-plugin-codeblock{margin:0;padding:8px 10px;border-radius:6px;background:var(--cx-surface-subtle);border:1px solid var(--cx-border);overflow:auto;overscroll-behavior:contain;max-height:260px;font-size:12px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
.codex-plugin-diff{margin:0;padding:8px 10px;border-radius:6px;background:var(--cx-surface-subtle);border:1px solid var(--cx-border);overflow:auto;overscroll-behavior:contain;max-height:260px;font-size:12px;line-height:1.45;white-space:pre}
.codex-plugin-item-card{border:1px solid var(--cx-border);border-radius:8px;padding:8px 10px;background:var(--cx-surface);display:grid;gap:6px}
.codex-plugin-item-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:600}
.codex-plugin-approval{border:1px solid var(--cx-warn-bd);border-radius:10px;padding:12px;background:var(--cx-warn-bg);display:grid;gap:8px}
.codex-plugin-approval-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px}
.codex-plugin-approval-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.codex-plugin-question{display:grid;gap:6px;padding:8px;border-radius:6px;background:var(--cx-surface);border:1px solid var(--cx-border)}
.codex-plugin-option-row{display:flex;flex-wrap:wrap;gap:6px}
.codex-plugin-composer{border-top:1px solid var(--cx-border);background:var(--cx-surface);padding:10px 14px;display:grid;gap:8px;flex-shrink:0}
.codex-plugin-composer-options{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.codex-plugin-composer-footer{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.codex-plugin-usage{display:flex;flex-direction:column;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;border-left:1px solid var(--cx-border);background:var(--cx-surface);padding:12px;gap:12px}
.codex-plugin-root textarea{overscroll-behavior:contain}
.codex-plugin-root::-webkit-scrollbar,.codex-plugin-root ::-webkit-scrollbar{width:8px;height:8px}
.codex-plugin-root::-webkit-scrollbar-track,.codex-plugin-root ::-webkit-scrollbar-track,.codex-plugin-root::-webkit-scrollbar-corner,.codex-plugin-root ::-webkit-scrollbar-corner{background:transparent}
.codex-plugin-root::-webkit-scrollbar-button,.codex-plugin-root ::-webkit-scrollbar-button{display:none;width:0;height:0}
.codex-plugin-root::-webkit-scrollbar-thumb,.codex-plugin-root ::-webkit-scrollbar-thumb{background-color:var(--cx-scroll-thumb);border:2px solid transparent;background-clip:content-box;border-radius:999px;min-height:28px;min-width:28px}
.codex-plugin-rail-list:hover::-webkit-scrollbar-thumb,.codex-plugin-timeline:hover::-webkit-scrollbar-thumb,.codex-plugin-usage:hover::-webkit-scrollbar-thumb,.codex-plugin-codeblock:hover::-webkit-scrollbar-thumb,.codex-plugin-diff:hover::-webkit-scrollbar-thumb,.codex-plugin-root textarea:hover::-webkit-scrollbar-thumb{background-color:var(--cx-scroll-thumb-active)}
.codex-plugin-root::-webkit-scrollbar-thumb:hover,.codex-plugin-root ::-webkit-scrollbar-thumb:hover{background-color:var(--cx-scroll-thumb-hover)}
@supports not selector(::-webkit-scrollbar){
  .codex-plugin-rail-list,.codex-plugin-timeline,.codex-plugin-usage,.codex-plugin-codeblock,.codex-plugin-diff,.codex-plugin-root textarea{scrollbar-width:thin;scrollbar-color:var(--cx-scroll-thumb-active) transparent}
}
.codex-plugin-section{border:1px solid var(--cx-border);border-radius:8px;padding:10px;display:grid;gap:8px;background:var(--background,transparent)}
.codex-plugin-section-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:600}
.codex-plugin-meter{display:grid;gap:4px}
.codex-plugin-meter-row{display:flex;justify-content:space-between;gap:6px;font-size:12px;font-variant-numeric:tabular-nums}
.codex-plugin-meter-track{height:6px;border-radius:999px;background:var(--cx-border);overflow:hidden}
.codex-plugin-meter-fill{height:100%;border-radius:999px;background:#2563eb;transition:width 150ms ease}
.codex-plugin-meter-fill[data-tone="warn"]{background:#d97706}
.codex-plugin-meter-fill[data-tone="error"]{background:#dc2626}
.codex-plugin-stats-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.codex-plugin-stat-box{border:1px solid var(--cx-border);border-radius:6px;padding:7px 8px;display:grid;gap:2px;background:var(--cx-surface)}
.codex-plugin-stat-label{font-size:11px;color:var(--cx-muted)}
.codex-plugin-stat-value{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.codex-plugin-bars{display:flex;align-items:flex-end;gap:3px;height:52px;padding-top:6px}
.codex-plugin-bar-col{flex:1;min-width:6px;background:#2563eb;border-radius:3px 3px 0 0;opacity:0.85}
.codex-plugin-device-box{border:1px solid var(--cx-busy-bd);background:var(--cx-busy-bg);border-radius:8px;padding:10px;display:grid;gap:6px}
.codex-plugin-device-code{font-size:18px;font-weight:700;letter-spacing:0.12em}
.codex-plugin-empty{margin:auto;max-width:420px;text-align:center;display:grid;gap:8px;padding:24px;border:1px dashed var(--cx-border);border-radius:10px;background:var(--cx-surface)}
.codex-plugin-settings{height:auto;padding:16px;gap:12px;background:transparent}
.codex-plugin-settings-head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:10px}
.codex-plugin-settings-title{display:grid;gap:4px;min-width:0;flex:1}
.codex-plugin-settings-title h3{font-size:14px;font-weight:600}
.codex-plugin-settings-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.codex-plugin-settings-homes{display:grid;gap:8px}
.codex-plugin-settings-home{border:1px solid var(--cx-border);border-radius:8px;padding:8px 10px;display:grid;gap:4px;background:var(--cx-surface)}
.codex-plugin-settings-home-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.codex-plugin-settings-home-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px}
.codex-plugin-mobile-nav{display:none;gap:6px;padding:8px 12px;border-bottom:1px solid var(--cx-border);background:var(--cx-surface)}
@container(max-width:759px){
  .codex-plugin-mobile-nav{display:flex}
  .codex-plugin-body,.codex-plugin-body[data-usage-open="true"]{grid-template-columns:minmax(0,1fr)}
  .codex-plugin-rail,.codex-plugin-main,.codex-plugin-usage{border:0}
  .codex-plugin-body[data-compact-pane="threads"] .codex-plugin-main,.codex-plugin-body[data-compact-pane="threads"] .codex-plugin-usage{display:none}
  .codex-plugin-body[data-compact-pane="chat"] .codex-plugin-rail,.codex-plugin-body[data-compact-pane="chat"] .codex-plugin-usage{display:none}
  .codex-plugin-body[data-compact-pane="usage"] .codex-plugin-rail,.codex-plugin-body[data-compact-pane="usage"] .codex-plugin-main{display:none}
}
@media(prefers-reduced-motion:reduce){.codex-plugin-thread-card,.codex-plugin-meter-fill{transition:none}}
`;
