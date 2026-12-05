#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod recording;
fn main() {
    tauri::Builder::default()
        .manage(recording::Recorder::default())
        .invoke_handler(tauri::generate_handler![recording::recording_start,recording::recording_append,recording::recording_finish,recording::recording_abort,recording::recording_folder,recording::recording_trim,recording::recording_master])
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar ASMR Creator");
}
