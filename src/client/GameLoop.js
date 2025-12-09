// Game Loop Module - Thin orchestrator (Phase 5)
// Delegates to ClientUpdate and ClientRender modules
// Multiplayer-only game - no single-player fallbacks

function update(dt) {
	if (typeof window.clientUpdate?.update === 'function') {
		window.clientUpdate.update(dt);
	}
}

function render() {
	if (typeof window.clientRender?.render === 'function') {
		window.clientRender.render();
	}
}

function frame(ts) {
	const dt = Math.min(0.033, (ts - state.lastTimestamp) / 1000 || 0);
	state.lastTimestamp = ts;
	state._lastDt = dt;

	// Update FPS tracking
	if (window.gameDebugger) {
		window.gameDebugger.updateFps();
	}

	update(dt);
	
	// Send player input to server
	sendPlayerInput();
	
	render();

	requestAnimationFrame(frame);
}

// Export for use by main.js
window.gameLoop = { update, render, frame };
