use crate::database_manager::DatabaseManager;

pub fn recover_on_startup(db: &DatabaseManager) -> Result<usize, rusqlite::Error> {
    db.mark_in_flight_interrupted()
}
