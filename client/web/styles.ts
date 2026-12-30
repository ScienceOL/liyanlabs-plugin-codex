export const styles = `
.codex-plugin-root{container-type:inline-size;color-scheme:light;display:flex;flex-direction:column;height:100%;min-height:0;min-width:0;position:relative;background:var(--cx-bg);color:var(--cx-fg);font-size:13.5px;line-height:1.5;-webkit-font-smoothing:antialiased;--cx-bg:var(--background,#ffffff);--cx-card:var(--card,#fafafa);--cx-surface:var(--card,#ffffff);--cx-surface-subtle:var(--accent,#f3f4f6);--cx-hover:rgba(0,0,0,0.04);--cx-active:rgba(0,0,0,0.075);--cx-border:var(--border,rgba(0,0,0,0.075));--cx-border-strong:rgba(0,0,0,0.13);--cx-fg:var(--foreground,#141416);--cx-fg-secondary:#52525b;--cx-muted:var(--muted-foreground,#8a8a93);--cx-primary:#141416;--cx-primary-fg:#ffffff;--cx-bar-track:rgba(0,0,0,0.08);--cx-bar-fill:#18181b;--cx-spark:rgba(0,0,0,0.14);--cx-spark-peak:#18181b;--cx-shadow-card:0 1px 2px rgba(0,0,0,0.03);--cx-shadow-composer:0 6px 24px rgba(0,0,0,0.05);--cx-shadow-pop:0 18px 48px rgba(0,0,0,0.14),0 0 0 1px rgba(0,0,0,0.07);--cx-scroll-thumb:rgba(115,115,115,0.22);--cx-scroll-thumb-active:rgba(115,115,115,0.38);--cx-scroll-thumb-hover:rgba(115,115,115,0.58);--cx-ok-dot:#22c55e;--cx-ok-bg:rgba(22,163,74,0.1);--cx-ok-fg:#15803d;--cx-ok-bd:rgba(22,163,74,0.25);--cx-busy-dot:#2563eb;--cx-busy-bg:rgba(37,99,235,0.09);--cx-busy-fg:#2563eb;--cx-busy-bd:rgba(37,99,235,0.24);--cx-warn-dot:#f59e0b;--cx-warn-bg:rgba(217,119,6,0.07);--cx-warn-fg:#b45309;--cx-warn-bd:rgba(217,119,6,0.28);--cx-err-bg:rgba(220,38,38,0.08);--cx-err-fg:#dc2626;--cx-err-bd:rgba(220,38,38,0.24)}
.codex-plugin-root[data-theme="dark"],.dark .codex-plugin-root{color-scheme:dark;--cx-bg:var(--background,#0c0c0e);--cx-card:#111114;--cx-surface:#131316;--cx-surface-subtle:#18181c;--cx-hover:rgba(255,255,255,0.042);--cx-active:rgba(255,255,255,0.08);--cx-border:var(--border,rgba(255,255,255,0.07));--cx-border-strong:rgba(255,255,255,0.13);--cx-fg:var(--foreground,#f4f4f5);--cx-fg-secondary:#a1a1aa;--cx-muted:var(--muted-foreground,#71717a);--cx-primary:#f4f4f5;--cx-primary-fg:#0c0c0e;--cx-bar-track:rgba(255,255,255,0.09);--cx-bar-fill:#e4e4e7;--cx-spark:rgba(255,255,255,0.16);--cx-spark-peak:#f4f4f5;--cx-shadow-card:0 1px 2px rgba(0,0,0,0.25);--cx-shadow-composer:0 10px 32px rgba(0,0,0,0.38);--cx-shadow-pop:0 24px 64px rgba(0,0,0,0.68),0 0 0 1px rgba(255,255,255,0.09);--cx-scroll-thumb:rgba(255,255,255,0.16);--cx-scroll-thumb-active:rgba(255,255,255,0.28);--cx-scroll-thumb-hover:rgba(255,255,255,0.46);--cx-ok-dot:#4ade80;--cx-ok-bg:rgba(74,222,128,0.12);--cx-ok-fg:#4ade80;--cx-ok-bd:rgba(74,222,128,0.25);--cx-busy-dot:#60a5fa;--cx-busy-bg:rgba(96,165,250,0.12);--cx-busy-fg:#60a5fa;--cx-busy-bd:rgba(96,165,250,0.26);--cx-warn-dot:#fbbf24;--cx-warn-bg:rgba(251,191,36,0.075);--cx-warn-fg:#fbbf24;--cx-warn-bd:rgba(251,191,36,0.24);--cx-err-bg:rgba(248,113,113,0.1);--cx-err-fg:#f87171;--cx-err-bd:rgba(248,113,113,0.26)}
.codex-plugin-root *{box-sizing:border-box}
.codex-plugin-root h2,.codex-plugin-root h3,.codex-plugin-root h4,.codex-plugin-root p{margin:0}
.codex-plugin-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}
.codex-plugin-muted{color:var(--cx-muted)}
.codex-plugin-dot{width:6px;height:6px;border-radius:999px;flex-shrink:0;display:inline-block}
.codex-plugin-dot[data-tone="ok"]{background:var(--cx-ok-dot)}
.codex-plugin-dot[data-tone="warn"]{background:var(--cx-warn-dot)}
.codex-plugin-dot[data-tone="busy"]{background:var(--cx-busy-dot)}
.codex-plugin-dot[data-tone="error"]{background:var(--cx-err-fg)}
.codex-plugin-dot[data-tone="muted"]{background:var(--cx-muted)}
.codex-plugin-topbar{height:52px;flex-shrink:0;border-bottom:1px solid var(--cx-border);padding:0 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;background:var(--cx-bg);position:relative;z-index:20}
.codex-plugin-topbar-left{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
.codex-plugin-topbar-right{display:flex;align-items:center;gap:8px;flex-shrink:0}
.codex-plugin-title{font-size:14px;font-weight:600;letter-spacing:-0.01em;color:var(--cx-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.codex-plugin-divider-v{width:1px;height:14px;background:var(--cx-border-strong);flex-shrink:0}
.codex-plugin-quiet-btn{appearance:none;border:0;background:transparent;color:var(--cx-fg-secondary);display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 8px;border-radius:7px;font-size:12.5px;cursor:pointer;min-width:0;transition:background-color 140ms ease,color 140ms ease}
.codex-plugin-quiet-btn:hover,.codex-plugin-quiet-btn[data-open="true"]{background:var(--cx-hover);color:var(--cx-fg)}
.codex-plugin-quiet-btn:disabled{opacity:0.45;cursor:not-allowed}
.codex-plugin-icon-btn{appearance:none;border:0;background:transparent;color:var(--cx-fg-secondary);width:28px;height:28px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:background-color 140ms ease,color 140ms ease}
.codex-plugin-icon-btn:hover,.codex-plugin-icon-btn[data-open="true"]{background:var(--cx-hover);color:var(--cx-fg)}
.codex-plugin-icon-btn:disabled{opacity:0.45;cursor:not-allowed}
.codex-plugin-spin{animation:codex-plugin-spin 900ms linear infinite}
@keyframes codex-plugin-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.codex-plugin-quota-pill{appearance:none;border:1px solid var(--cx-border);background:var(--cx-card);color:var(--cx-fg-secondary);border-radius:999px;height:28px;padding:0 11px;font-size:12px;display:inline-flex;align-items:center;gap:7px;cursor:pointer;font-variant-numeric:tabular-nums;white-space:nowrap;transition:border-color 140ms ease,background-color 140ms ease,color 140ms ease}
.codex-plugin-quota-pill:hover,.codex-plugin-quota-pill[data-open="true"]{border-color:var(--cx-border-strong);background:var(--cx-surface-subtle);color:var(--cx-fg)}
.codex-plugin-quota-pill strong{font-weight:600;color:var(--cx-fg)}
.codex-plugin-sep{opacity:0.4}
.codex-plugin-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--cx-border);border-radius:999px;padding:1px 8px;font-size:11px;line-height:1.5;white-space:nowrap;background:var(--cx-surface-subtle);color:var(--cx-muted)}
.codex-plugin-chip[data-tone="ok"]{background:var(--cx-ok-bg);color:var(--cx-ok-fg);border-color:var(--cx-ok-bd)}
.codex-plugin-chip[data-tone="busy"]{background:var(--cx-busy-bg);color:var(--cx-busy-fg);border-color:var(--cx-busy-bd)}
.codex-plugin-chip[data-tone="warn"]{background:var(--cx-warn-bg);color:var(--cx-warn-fg);border-color:var(--cx-warn-bd)}
.codex-plugin-chip[data-tone="error"]{background:var(--cx-err-bg);color:var(--cx-err-fg);border-color:var(--cx-err-bd)}
.codex-plugin-banner{padding:8px 20px;border-bottom:1px solid var(--cx-border);font-size:12px;display:flex;align-items:center;justify-content:center;gap:8px;flex-shrink:0}
.codex-plugin-banner[data-tone="error"]{background:var(--cx-err-bg);color:var(--cx-err-fg)}
.codex-plugin-banner[data-tone="warn"]{background:var(--cx-warn-bg);color:var(--cx-warn-fg)}
.codex-plugin-hub{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:24px 20px 48px}
.codex-plugin-hub-inner{max-width:760px;margin:0 auto;display:flex;flex-direction:column;gap:20px}
.codex-plugin-status-strip{background:var(--cx-card);border:1px solid var(--cx-border);border-radius:14px;padding:15px 18px;box-shadow:var(--cx-shadow-card);display:flex;flex-direction:column;gap:13px}
.codex-plugin-status-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.codex-plugin-plan-id{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}
.codex-plugin-plan-badge{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:var(--cx-fg)}
.codex-plugin-plan-meta{font-size:12px;color:var(--cx-muted);overflow:hidden;text-overflow:ellipsis}
.codex-plugin-meters-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
.codex-plugin-meter{display:flex;flex-direction:column;gap:5px}
.codex-plugin-meter-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12px;font-variant-numeric:tabular-nums}
.codex-plugin-meter-label{color:var(--cx-fg-secondary)}
.codex-plugin-meter-val{font-weight:600;color:var(--cx-fg)}
.codex-plugin-meter-track{height:4px;border-radius:999px;background:var(--cx-bar-track);overflow:hidden}
.codex-plugin-meter-fill{height:100%;border-radius:999px;background:var(--cx-bar-fill);transition:width 150ms ease}
.codex-plugin-meter-fill[data-tone="warn"]{background:var(--cx-warn-dot)}
.codex-plugin-meter-fill[data-tone="error"]{background:var(--cx-err-fg)}
.codex-plugin-meter-foot{font-size:11.5px;color:var(--cx-muted);font-variant-numeric:tabular-nums}
.codex-plugin-status-extra{padding-top:13px;border-top:1px solid var(--cx-border);display:flex;flex-direction:column;gap:12px}
.codex-plugin-extra-row{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;flex-wrap:wrap}
.codex-plugin-extra-stats{display:flex;flex-direction:column;gap:3px}
.codex-plugin-extra-title{font-size:12px;font-weight:500;color:var(--cx-fg-secondary)}
.codex-plugin-extra-nums{font-size:12px;color:var(--cx-muted);font-variant-numeric:tabular-nums}
.codex-plugin-extra-nums strong{color:var(--cx-fg);font-weight:600}
.codex-plugin-bars{display:flex;align-items:flex-end;gap:4px;height:30px}
.codex-plugin-bars[data-compact="true"]{width:216px;flex-shrink:0}
.codex-plugin-bar-col{flex:1;min-width:4px;min-height:3px;border-radius:2.5px;background:var(--cx-spark)}
.codex-plugin-bar-col[data-peak="true"]{background:var(--cx-spark-peak)}
.codex-plugin-env-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--cx-muted);flex-wrap:wrap}
.codex-plugin-inline-alert{padding:8px 11px;border-radius:9px;font-size:12px;border:1px solid var(--cx-err-bd);background:var(--cx-err-bg);color:var(--cx-err-fg)}
.codex-plugin-credit-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 10px;border-radius:9px;border:1px solid var(--cx-border);background:var(--cx-bg);font-size:12px}
.codex-plugin-composer-box{background:var(--cx-surface);border:1px solid var(--cx-border-strong);border-radius:16px;padding:12px 14px 10px;box-shadow:var(--cx-shadow-composer);position:relative;display:flex;flex-direction:column;gap:8px;transition:border-color 140ms ease}
.codex-plugin-composer-box:focus-within{border-color:var(--cx-muted)}
.codex-plugin-composer-textarea{width:100%;border:0;outline:none;background:transparent;resize:none;font:inherit;font-size:13.5px;line-height:1.55;min-height:44px;max-height:160px;color:var(--cx-fg);overscroll-behavior:contain;padding:0}
.codex-plugin-composer-textarea::placeholder{color:var(--cx-muted)}
.codex-plugin-composer-bar{display:flex;align-items:center;justify-content:space-between;gap:8px}
.codex-plugin-composer-meta{display:flex;align-items:center;gap:4px;min-width:0;flex-wrap:wrap}
.codex-plugin-meta-chip{appearance:none;border:0;background:transparent;color:var(--cx-muted);display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border-radius:7px;font-size:12px;cursor:pointer;white-space:nowrap;max-width:260px;transition:background-color 140ms ease,color 140ms ease}
.codex-plugin-meta-chip:hover,.codex-plugin-meta-chip[data-open="true"]{background:var(--cx-hover);color:var(--cx-fg-secondary)}
.codex-plugin-meta-chip span{overflow:hidden;text-overflow:ellipsis}
.codex-plugin-send-group{display:flex;align-items:center;gap:8px;flex-shrink:0}
.codex-plugin-send-btn{appearance:none;border:0;width:30px;height:30px;border-radius:999px;background:var(--cx-primary);color:var(--cx-primary-fg);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:opacity 140ms ease,transform 120ms ease}
.codex-plugin-send-btn:hover:not(:disabled){opacity:0.88}
.codex-plugin-send-btn:active:not(:disabled){transform:scale(0.95)}
.codex-plugin-send-btn:disabled{opacity:0.35;cursor:not-allowed}
.codex-plugin-steer-btn{appearance:none;border:0;height:30px;padding:0 12px;border-radius:999px;background:var(--cx-primary);color:var(--cx-primary-fg);font-size:12px;font-weight:500;display:inline-flex;align-items:center;gap:5px;cursor:pointer}
.codex-plugin-steer-btn:disabled{opacity:0.35;cursor:not-allowed}
.codex-plugin-list-section{display:flex;flex-direction:column;gap:6px}
.codex-plugin-list-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 2px 4px;flex-wrap:wrap}
.codex-plugin-seg-tabs{display:inline-flex;align-items:center;gap:16px}
.codex-plugin-seg-tab{appearance:none;border:0;background:transparent;font-size:13px;color:var(--cx-muted);padding:2px 0;cursor:pointer;transition:color 140ms ease}
.codex-plugin-seg-tab:hover{color:var(--cx-fg-secondary)}
.codex-plugin-seg-tab[aria-pressed="true"]{color:var(--cx-fg);font-weight:600}
.codex-plugin-list-filters{display:flex;align-items:center;gap:8px}
.codex-plugin-search-wrap{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 9px;border-radius:8px;border:1px solid var(--cx-border);background:var(--cx-card);color:var(--cx-muted)}
.codex-plugin-search-wrap:focus-within{border-color:var(--cx-border-strong);color:var(--cx-fg-secondary)}
.codex-plugin-search-input{border:0;outline:none;background:transparent;width:150px;font:inherit;font-size:12px;color:var(--cx-fg)}
.codex-plugin-search-input::placeholder{color:var(--cx-muted)}
.codex-plugin-rows{display:flex;flex-direction:column;border-top:1px solid var(--cx-border)}
.codex-plugin-row{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:12px 12px;border-bottom:1px solid var(--cx-border);position:relative;transition:background-color 120ms ease}
.codex-plugin-row:hover{background:var(--cx-hover)}
.codex-plugin-row-btn{appearance:none;border:0;background:transparent;color:inherit;text-align:left;padding:0;cursor:pointer;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;width:100%;min-width:0}
.codex-plugin-row-body{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px}
.codex-plugin-row-title-line{display:flex;align-items:center;gap:8px;min-width:0}
.codex-plugin-row-title{font-size:13.5px;font-weight:500;color:var(--cx-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.codex-plugin-row-snippet{font-size:12.5px;color:var(--cx-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.codex-plugin-row-right{display:flex;align-items:center;gap:12px;flex-shrink:0;padding-top:1px;position:relative}
.codex-plugin-row-folder{font-size:12px;color:var(--cx-muted);max-width:136px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.codex-plugin-row-time{font-size:12px;color:var(--cx-muted);font-variant-numeric:tabular-nums;min-width:52px;text-align:right;transition:opacity 120ms ease}
.codex-plugin-row:hover .codex-plugin-row-time,.codex-plugin-row[data-menu-open="true"] .codex-plugin-row-time{opacity:0}
.codex-plugin-row-more{appearance:none;border:0;background:transparent;position:absolute;right:12px;top:12px;width:24px;height:24px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;color:var(--cx-muted);cursor:pointer;opacity:0;pointer-events:none;transition:opacity 120ms ease,background-color 120ms ease,color 120ms ease}
.codex-plugin-row:hover .codex-plugin-row-more,.codex-plugin-row:focus-within .codex-plugin-row-more,.codex-plugin-row[data-menu-open="true"] .codex-plugin-row-more{opacity:1;pointer-events:auto}
.codex-plugin-row-more:hover{background:var(--cx-active);color:var(--cx-fg)}
.codex-plugin-rename-row{display:flex;gap:6px;align-items:center;width:100%}
.codex-plugin-status-pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:500;padding:1px 7px;border-radius:999px;flex-shrink:0}
.codex-plugin-status-pill[data-tone="warn"]{color:var(--cx-warn-fg);background:var(--cx-warn-bg);border:1px solid var(--cx-warn-bd)}
.codex-plugin-status-pill[data-tone="busy"]{color:var(--cx-busy-fg);background:var(--cx-busy-bg)}
.codex-plugin-status-pill[data-tone="error"]{color:var(--cx-err-fg);background:var(--cx-err-bg)}
.codex-plugin-thread-view{flex:1;min-height:0;display:flex;flex-direction:column;position:relative;background:var(--cx-bg)}
.codex-plugin-timeline{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:20px 20px 28px}
.codex-plugin-reading-col{max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:18px}
.codex-plugin-load-more{appearance:none;border:0;background:transparent;align-self:center;font-size:12px;color:var(--cx-muted);padding:5px 12px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.codex-plugin-load-more:hover:not(:disabled){background:var(--cx-hover);color:var(--cx-fg-secondary)}
.codex-plugin-turn{display:flex;flex-direction:column;gap:10px}
.codex-plugin-turn-meta{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--cx-muted)}
.codex-plugin-bubble-user{align-self:flex-end;max-width:82%;background:var(--cx-surface-subtle);border:1px solid var(--cx-border);border-radius:16px 16px 4px 16px;padding:10px 14px;font-size:13.5px;line-height:1.62;color:var(--cx-fg);white-space:pre-wrap;overflow-wrap:anywhere}
.codex-plugin-prose{min-width:0;font-size:14px;line-height:1.72;color:var(--cx-fg);white-space:pre-wrap;overflow-wrap:anywhere}
.codex-plugin-trace{display:flex;flex-direction:column}
.codex-plugin-trace-trigger{appearance:none;border:0;background:transparent;display:flex;align-items:center;gap:8px;padding:4px 8px;margin:0 -8px;border-radius:7px;font-size:12.5px;color:var(--cx-muted);text-align:left;cursor:pointer;width:calc(100% + 16px);transition:background-color 120ms ease,color 120ms ease}
.codex-plugin-trace-trigger:hover{background:var(--cx-hover);color:var(--cx-fg-secondary)}
.codex-plugin-trace-chev{width:12px;font-size:10px;text-align:center;flex-shrink:0;transition:transform 140ms ease;display:inline-block}
.codex-plugin-trace-trigger[aria-expanded="true"] .codex-plugin-trace-chev{transform:rotate(90deg)}
.codex-plugin-trace-kind{flex-shrink:0}
.codex-plugin-trace-summary{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
.codex-plugin-trace-exit{font-size:11.5px;flex-shrink:0}
.codex-plugin-trace-exit[data-tone="ok"]{color:var(--cx-ok-fg)}
.codex-plugin-trace-exit[data-tone="error"]{color:var(--cx-err-fg)}
.codex-plugin-trace-exit[data-tone="busy"]{color:var(--cx-busy-fg)}
.codex-plugin-trace-body{margin:4px 0 6px 20px;display:flex;flex-direction:column;gap:6px}
.codex-plugin-codeblock{margin:0;padding:9px 12px;border-radius:10px;background:var(--cx-card);border:1px solid var(--cx-border);overflow:auto;overscroll-behavior:contain;max-height:260px;font-size:11.5px;line-height:1.55;color:var(--cx-fg-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.codex-plugin-diff{margin:0;padding:9px 12px;border-radius:10px;background:var(--cx-card);border:1px solid var(--cx-border);overflow:auto;overscroll-behavior:contain;max-height:260px;font-size:11.5px;line-height:1.55;color:var(--cx-fg-secondary);white-space:pre}
.codex-plugin-error-card{border:1px solid var(--cx-err-bd);border-radius:10px;padding:10px 12px;background:var(--cx-err-bg);color:var(--cx-err-fg);font-size:12.5px;white-space:pre-wrap;overflow-wrap:anywhere}
.codex-plugin-approval{border:1px solid var(--cx-warn-bd);border-radius:12px;padding:14px 16px;background:var(--cx-warn-bg);display:flex;flex-direction:column;gap:10px}
.codex-plugin-approval-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;font-weight:600}
.codex-plugin-approval-title{display:inline-flex;align-items:center;gap:8px;color:var(--cx-fg)}
.codex-plugin-approval-tag{font-size:11.5px;font-weight:500;color:var(--cx-warn-fg)}
.codex-plugin-approval-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.codex-plugin-question{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:8px;background:var(--cx-card);border:1px solid var(--cx-border)}
.codex-plugin-option-row{display:flex;flex-wrap:wrap;gap:6px}
.codex-plugin-thread-composer-wrap{flex-shrink:0;padding:8px 20px 18px;background:var(--cx-bg)}
.codex-plugin-thread-composer-inner{max-width:720px;margin:0 auto}
.codex-plugin-popover{position:absolute;background:var(--cx-surface);border-radius:14px;box-shadow:var(--cx-shadow-pop);z-index:60;overscroll-behavior:contain}
.codex-plugin-quota-popover{top:48px;right:16px;width:316px;max-height:min(76vh,540px);overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:13px}
.codex-plugin-qpop-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding-bottom:12px;border-bottom:1px solid var(--cx-border)}
.codex-plugin-qpop-email{font-size:13px;font-weight:600;color:var(--cx-fg);word-break:break-all}
.codex-plugin-qpop-sub{font-size:11.5px;color:var(--cx-muted);margin-top:2px}
.codex-plugin-qpop-section{padding-bottom:12px;border-bottom:1px solid var(--cx-border);display:flex;flex-direction:column;gap:10px}
.codex-plugin-menu-popover{width:176px;padding:5px;border-radius:10px;display:flex;flex-direction:column;gap:1px}
.codex-plugin-menu-item{appearance:none;border:0;background:transparent;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:30px;padding:5px 9px;border-radius:6px;font-size:12.5px;color:var(--cx-fg-secondary);text-align:left;cursor:pointer}
.codex-plugin-menu-item:hover:not(:disabled){background:var(--cx-hover);color:var(--cx-fg)}
.codex-plugin-menu-item:disabled{opacity:0.45;cursor:not-allowed}
.codex-plugin-menu-item[data-tone="danger"]{color:var(--cx-err-fg)}
.codex-plugin-menu-item[data-tone="danger"]:hover:not(:disabled){background:var(--cx-err-bg)}
.codex-plugin-switcher-popover{top:48px;left:16px;width:min(320px,calc(100% - 32px));max-height:340px;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:2px}
.codex-plugin-switcher-label{font-size:11px;color:var(--cx-muted);padding:4px 8px 6px}
.codex-plugin-switcher-item{appearance:none;border:0;background:transparent;display:flex;flex-direction:column;gap:2px;width:100%;padding:8px 9px;border-radius:8px;text-align:left;cursor:pointer;color:var(--cx-fg)}
.codex-plugin-switcher-item:hover{background:var(--cx-hover)}
.codex-plugin-switcher-item[data-active="true"]{background:var(--cx-active)}
.codex-plugin-switcher-title{font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.codex-plugin-switcher-sub{font-size:11.5px;color:var(--cx-muted)}
.codex-plugin-options-popover{bottom:calc(100% + 8px);left:10px;width:min(288px,calc(100% - 20px));max-height:360px;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.codex-plugin-composer-box[data-mode="hub"] .codex-plugin-options-popover{top:calc(100% + 8px);bottom:auto}
.codex-plugin-composer-box[data-mode="thread"] .codex-plugin-options-popover{bottom:calc(100% + 8px);top:auto}
.codex-plugin-opt-group{display:flex;flex-direction:column;gap:5px}
.codex-plugin-opt-label{font-size:11px;color:var(--cx-muted)}
.codex-plugin-opt-pills{display:flex;flex-wrap:wrap;gap:5px}
.codex-plugin-opt-pill{appearance:none;font-size:11.5px;padding:4px 8px;border-radius:6px;border:1px solid var(--cx-border);background:transparent;color:var(--cx-fg-secondary);cursor:pointer;transition:background-color 120ms ease,color 120ms ease,border-color 120ms ease}
.codex-plugin-opt-pill:hover{background:var(--cx-hover);color:var(--cx-fg)}
.codex-plugin-opt-pill[data-selected="true"]{background:var(--cx-primary);color:var(--cx-primary-fg);border-color:var(--cx-primary)}
.codex-plugin-device-box{border:1px solid var(--cx-busy-bd);background:var(--cx-busy-bg);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;font-size:12px}
.codex-plugin-device-code{font-size:17px;font-weight:700;letter-spacing:0.12em}
.codex-plugin-empty-state{padding:36px 16px;text-align:center;color:var(--cx-muted);font-size:13px}
.codex-plugin-root textarea{overscroll-behavior:contain}
.codex-plugin-root::-webkit-scrollbar,.codex-plugin-root ::-webkit-scrollbar{width:8px;height:8px}
.codex-plugin-root::-webkit-scrollbar-track,.codex-plugin-root ::-webkit-scrollbar-track,.codex-plugin-root::-webkit-scrollbar-corner,.codex-plugin-root ::-webkit-scrollbar-corner{background:transparent}
.codex-plugin-root::-webkit-scrollbar-button,.codex-plugin-root ::-webkit-scrollbar-button{display:none;width:0;height:0}
.codex-plugin-root::-webkit-scrollbar-thumb,.codex-plugin-root ::-webkit-scrollbar-thumb{background-color:var(--cx-scroll-thumb);border:2px solid transparent;background-clip:content-box;border-radius:999px;min-height:28px;min-width:28px}
.codex-plugin-hub:hover::-webkit-scrollbar-thumb,.codex-plugin-timeline:hover::-webkit-scrollbar-thumb,.codex-plugin-popover:hover::-webkit-scrollbar-thumb,.codex-plugin-codeblock:hover::-webkit-scrollbar-thumb,.codex-plugin-diff:hover::-webkit-scrollbar-thumb,.codex-plugin-root textarea:hover::-webkit-scrollbar-thumb{background-color:var(--cx-scroll-thumb-active)}
.codex-plugin-root::-webkit-scrollbar-thumb:hover,.codex-plugin-root ::-webkit-scrollbar-thumb:hover{background-color:var(--cx-scroll-thumb-hover)}
@supports not selector(::-webkit-scrollbar){
  .codex-plugin-hub,.codex-plugin-timeline,.codex-plugin-popover,.codex-plugin-codeblock,.codex-plugin-diff,.codex-plugin-root textarea{scrollbar-width:thin;scrollbar-color:var(--cx-scroll-thumb-active) transparent}
}
.codex-plugin-section{border:1px solid var(--cx-border);border-radius:8px;padding:10px;display:grid;gap:8px;background:var(--background,transparent)}
.codex-plugin-section-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:600}
.codex-plugin-settings{height:auto;padding:16px;gap:12px;background:transparent}
.codex-plugin-settings-head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:10px}
.codex-plugin-settings-title{display:grid;gap:4px;min-width:0;flex:1}
.codex-plugin-settings-title h3{font-size:14px;font-weight:600}
.codex-plugin-settings-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.codex-plugin-settings-homes{display:grid;gap:8px}
.codex-plugin-settings-home{border:1px solid var(--cx-border);border-radius:8px;padding:8px 10px;display:grid;gap:4px;background:var(--cx-surface)}
.codex-plugin-settings-home-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.codex-plugin-settings-home-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px}
.codex-plugin-thread-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;color:var(--cx-muted)}
@container(max-width:560px){
  .codex-plugin-topbar{padding:0 12px}
  .codex-plugin-hub{padding:16px 12px 36px}
  .codex-plugin-meters-grid{grid-template-columns:minmax(0,1fr);gap:14px}
  .codex-plugin-timeline{padding:14px 12px 22px}
  .codex-plugin-thread-composer-wrap{padding:6px 12px 14px}
  .codex-plugin-row-folder{display:none}
  .codex-plugin-search-input{width:112px}
  .codex-plugin-bars[data-compact="true"]{width:100%}
}
@media(hover:none){.codex-plugin-row-right{padding-right:28px}.codex-plugin-row-more{opacity:0.75;pointer-events:auto}.codex-plugin-row:hover .codex-plugin-row-time{opacity:1}}
@media(prefers-reduced-motion:reduce){.codex-plugin-meter-fill,.codex-plugin-trace-chev,.codex-plugin-spin{transition:none;animation:none}}
.codex-plugin-thread-empty{padding:28px 12px;text-align:center;font-size:13px;color:var(--cx-muted)}
.codex-plugin-trace-static{display:flex;align-items:center;gap:7px;padding:4px 6px;font-size:12px;color:var(--cx-muted)}
.codex-plugin-trace-prose{padding:8px 10px;border:1px solid var(--cx-border);border-radius:8px;background:var(--cx-surface);font-size:12.5px;line-height:1.58;color:var(--cx-text)}
.codex-plugin-trace-group{border:1px solid var(--cx-border);border-radius:10px;background:var(--cx-surface);padding:2px 4px}
.codex-plugin-trace-group-trigger{padding:5px 6px}
.codex-plugin-trace-group-body{padding:4px 4px 6px 14px;border-top:1px solid var(--cx-border);display:grid;gap:4px}
.codex-plugin-diff-line{display:inline}
.codex-plugin-diff-line[data-diff="add"]{color:var(--cx-ok)}
.codex-plugin-diff-line[data-diff="del"]{color:var(--cx-danger)}
.codex-plugin-diff-line[data-diff="hunk"]{color:var(--cx-accent)}
.codex-plugin-md{display:grid;gap:8px;white-space:normal;word-break:break-word;overflow-wrap:anywhere}
.codex-plugin-md-p{margin:0;line-height:1.6}
.codex-plugin-md-h{font-weight:700;line-height:1.35;margin-top:4px}
.codex-plugin-md-h1{font-size:16px}
.codex-plugin-md-h2{font-size:15px}
.codex-plugin-md-h3{font-size:14px}
.codex-plugin-md-h4{font-size:13px}
.codex-plugin-md-strong{font-weight:650}
.codex-plugin-md-em{font-style:italic}
.codex-plugin-md-strike{text-decoration:line-through;opacity:0.8}
.codex-plugin-md-code-inline{font-family:var(--cx-mono);font-size:12px;padding:1px 5px;border-radius:5px;background:var(--cx-surface);border:1px solid var(--cx-border)}
.codex-plugin-md-code-block{border:1px solid var(--cx-border);border-radius:8px;background:var(--cx-surface);overflow:hidden}
.codex-plugin-md-code-lang{padding:4px 10px;font-family:var(--cx-mono);font-size:10.5px;color:var(--cx-muted);border-bottom:1px solid var(--cx-border)}
.codex-plugin-md-pre{margin:0;padding:10px 12px;font-family:var(--cx-mono);font-size:12px;line-height:1.5;overflow-x:auto;white-space:pre}
.codex-plugin-md-quote{margin:0;padding:4px 0 4px 12px;border-left:3px solid var(--cx-accent);color:var(--cx-muted)}
.codex-plugin-md-list{margin:0;padding-left:20px;display:grid;gap:4px}
.codex-plugin-md-li{line-height:1.55}
.codex-plugin-md-link{color:var(--cx-accent);text-decoration:underline;text-underline-offset:2px}
.codex-plugin-md-table-wrap{overflow-x:auto;border:1px solid var(--cx-border);border-radius:8px}
.codex-plugin-md-table{width:100%;border-collapse:collapse;font-size:12px}
.codex-plugin-md-table th,.codex-plugin-md-table td{padding:6px 10px;border-bottom:1px solid var(--cx-border);text-align:left;vertical-align:top}
.codex-plugin-md-table th{font-weight:650;background:var(--cx-surface)}
.codex-plugin-md-table tr:last-child td{border-bottom:none}
.codex-plugin-md-hr{border:none;border-top:1px solid var(--cx-border);margin:4px 0}

`;
