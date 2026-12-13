use std::io::{self, Read};

use serde::Deserialize;
use sha2::{Digest, Sha256};

pub const LATEST_RELEASE: &str = "https://api.github.com/repos/motionedits246-max/Cutlane/releases/latest";
const RELEASE_DOWNLOAD: &str = "https://github.com/motionedits246-max/Cutlane/releases/download";
const MAX_INSTALLER: u64 = 512 * 1024 * 1024;

#[derive(Deserialize)]
pub struct Release {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    size: u64,
    digest: Option<String>,
}

pub struct UpdatePackage {
    pub version: String,
    pub url: String,
    pub size: u64,
    pub digest: String,
}

fn version(value: &str) -> Option<[u32; 3]> {
    let mut values = value.split('.');
    let mut version = [0; 3];
    for part in &mut version {
        let component = values.next()?;
        *part = component.parse().ok()?;
        if part.to_string() != component {
            return None;
        }
    }
    values.next().is_none().then_some(version)
}

fn digest_hex(digest: &[u8]) -> String {
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

impl Release {
    pub fn newer_than(self, installed: &str) -> Result<Option<UpdatePackage>, String> {
        let Some(number) = self.tag_name.strip_prefix('v') else {
            return Ok(None);
        };
        let Some(candidate) = version(number) else {
            return Ok(None);
        };
        let current = version(installed).ok_or("Cutlane has an invalid installed version.")?;
        if self.draft || self.prerelease || candidate <= current {
            return Ok(None);
        }
        let name = format!("Cutlane_{number}_x64-setup.exe");
        let url = format!("{RELEASE_DOWNLOAD}/{}/{name}", self.tag_name);
        let mut assets = self.assets.into_iter().filter(|asset| asset.name == name);
        let asset = assets.next().ok_or("This release has no Windows x64 installer yet.")?;
        if assets.next().is_some() || asset.browser_download_url != url || !(1..=MAX_INSTALLER).contains(&asset.size) {
            return Err("GitHub returned invalid installer metadata.".into());
        }
        let digest = asset.digest.as_deref().and_then(|value| value.strip_prefix("sha256:"))
            .filter(|hex| hex.len() == 64 && hex.bytes().all(|byte| byte.is_ascii_hexdigit()))
            .ok_or("GitHub has not published a SHA-256 digest for this installer.")?;
        Ok(Some(UpdatePackage { version: number.to_owned(), url, size: asset.size, digest: digest.to_ascii_lowercase() }))
    }
}

impl UpdatePackage {
    pub fn file_stem(&self) -> String {
        format!("Cutlane_{}_x64-{}", self.version, self.digest)
    }

    pub fn verify(&self, reader: impl Read) -> io::Result<bool> {
        let mut hasher = Sha256::new();
        let mut reader = reader.take(self.size + 1);
        let mut count = 0;
        let mut buffer = [0; 64 * 1024];
        loop {
            let read = reader.read(&mut buffer)?;
            if read == 0 {
                break;
            }
            hasher.update(&buffer[..read]);
            count += read as u64;
        }
        Ok(count == self.size && digest_hex(&hasher.finalize()) == self.digest)
    }
}

pub fn response_start(status: u16, content_range: Option<&str>, requested: u64, total: u64) -> Result<u64, String> {
    if status == 200 && content_range.is_none() {
        return Ok(0);
    }
    if status == 206 && requested > 0 && requested < total &&
        content_range == Some(format!("bytes {requested}-{}/{total}", total - 1).as_str())
    {
        return Ok(requested);
    }
    Err("The update server returned an unexpected byte range. Try checking for updates again.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, exe: &[u8]) -> Release {
        let name = format!("Cutlane_{}_x64-setup.exe", tag.trim_start_matches('v'));
        let url = format!("{RELEASE_DOWNLOAD}/{tag}/{name}");
        Release { tag_name: tag.into(), draft: false, prerelease: false, assets: vec![
            Asset { name, browser_download_url: url, size: exe.len() as u64, digest: Some(format!("sha256:{}", digest_hex(&Sha256::digest(exe)))) },
        ] }
    }

    #[test]
    fn accepts_only_newer_stable_windows_installers_with_a_digest() {
        assert!(release("v0.28.9", b"setup").newer_than("0.28.10").unwrap().is_none());
        assert!(release("v0.28.10", b"setup").newer_than("0.28.10").unwrap().is_none());
        assert!(release("presets-v5", b"recipe").newer_than("0.28.10").unwrap().is_none());
        assert!(release("v0.29.0-beta.1", b"setup").newer_than("0.28.10").unwrap().is_none());
        let mut candidate = release("v0.28.11", b"setup");
        candidate.prerelease = true;
        assert!(candidate.newer_than("0.28.10").unwrap().is_none());
        let mut candidate = release("v0.28.11", b"setup");
        candidate.assets[0].browser_download_url = "https://example.com/setup.exe".into();
        assert!(candidate.newer_than("0.28.10").is_err());
        let mut candidate = release("v0.28.11", b"setup");
        candidate.assets[0].digest = None;
        assert!(candidate.newer_than("0.28.10").is_err());
    }

    #[test]
    fn verifies_bytes_and_validates_resume_offsets() {
        let package = release("v0.28.11", b"setup").newer_than("0.28.10").unwrap().unwrap();
        assert!(package.verify(&b"setup"[..]).unwrap());
        assert!(!package.verify(&b"seTup"[..]).unwrap());
        assert!(!package.verify(&b"setup!"[..]).unwrap());
        assert!(!package.verify(&b"set"[..]).unwrap());
        assert_eq!(response_start(206, Some("bytes 2-4/5"), 2, 5).unwrap(), 2);
        assert_eq!(response_start(200, None, 2, 5).unwrap(), 0);
        assert!(response_start(206, Some("bytes 1-4/5"), 2, 5).is_err());
        assert!(response_start(206, Some("bytes 2-4/6"), 2, 5).is_err());
        assert!(response_start(206, Some("bytes 0-4/5"), 0, 5).is_err());
    }
}
