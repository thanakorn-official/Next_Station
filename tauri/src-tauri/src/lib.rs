use fare_core::{net, Plan, Pref};

/// Fare (all ticket types), the route to draw and the price for the user's ticked cards.
/// Called from the page with `__TAURI__.core.invoke('plan', {a, b, pref})`.
#[tauri::command]
fn plan(a: String, b: String, pref: Pref) -> Option<Plan> {
    net().plan(&a, &b, &pref)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![plan])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
