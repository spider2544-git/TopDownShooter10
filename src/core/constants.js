// Core constants and configuration
// Exported via window.GameConstants to avoid global scope pollution
if (typeof window !== 'undefined') {
    window.GameConstants = {
        DEBUG: true,
        ENABLE_DEBUG_LOGS: true,
        ENABLE_DAMAGE_LOGS: true
    };
}
