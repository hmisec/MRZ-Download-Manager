pub struct QueueConfig {
    pub id: String,
    pub name: String,
    pub max_concurrent: usize,
    pub paused: bool,
}
