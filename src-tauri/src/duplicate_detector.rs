#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DuplicateMatch {
    None,
    FilenameOnly,
    FilenameAndSize,
    FilenameAndHash,
}

pub fn classify_duplicate(
    same_name: bool,
    same_size: bool,
    same_sha256: bool,
) -> DuplicateMatch {
    if !same_name {
        return DuplicateMatch::None;
    }
    if same_sha256 {
        return DuplicateMatch::FilenameAndHash;
    }
    if same_size {
        return DuplicateMatch::FilenameAndSize;
    }
    DuplicateMatch::FilenameOnly
}
