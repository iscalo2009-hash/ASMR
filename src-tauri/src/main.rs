#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod recording;
mod updates;
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(recording::Recorder::default())
        .manage(recording::OfflineRecorder::default())
        .invoke_handler(tauri::generate_handler![recording::recording_start,recording::recording_append,recording::recording_finish,recording::recording_abort,recording::recording_folder,recording::recording_trim,recording::recording_master,recording::recording_voice_read,recording::offline_start,recording::offline_append,recording::offline_finish,recording::offline_abort,recording::projects::project_list,recording::projects::project_recover,recording::projects::project_open,recording::projects::project_save,recording::projects::project_audio,recording::projects::project_peaks,recording::projects::project_export,recording::projects::project_stems,recording::projects::project_stem_audio,recording::projects::project_stem_export,recording::projects::project_mix_audio,recording::projects::project_export_format,updates::creator_check_update,updates::creator_open_releases,updates::creator_install_update])
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar ASMR Creator");
}
