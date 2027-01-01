//! Raw terminal control via libc: raw mode, alternate screen, size, nonblocking input.
use std::io::Write;
use std::os::unix::io::AsRawFd;

pub struct Term {
    orig: libc::termios,
    pub w: usize,
    pub h: usize,
}

fn stdout_write(s: &str) {
    let mut out = std::io::stdout().lock();
    let _ = out.write_all(s.as_bytes());
    let _ = out.flush();
}

impl Term {
    pub fn enter() -> Option<Term> {
        unsafe {
            let mut term: libc::termios = std::mem::zeroed();
            if libc::tcgetattr(libc::STDIN_FILENO, &mut term) != 0 {
                return None;
            }
            let orig = term;
            libc::cfmakeraw(&mut term);
            term.c_cc[libc::VMIN] = 0;
            term.c_cc[libc::VTIME] = 0;
            libc::tcsetattr(libc::STDIN_FILENO, libc::TCSANOW, &term);
            // alternate screen, hide cursor, clear, no autowrap
            stdout_write("\x1b[?1049h\x1b[?25l\x1b[2J\x1b[?7l");
            let (w, h) = size();
            Some(Term { orig, w, h })
        }
    }
    pub fn restore(&self) {
        stdout_write("\x1b[0m\x1b[?7h\x1b[?25h\x1b[?1049l");
        unsafe {
            libc::tcsetattr(libc::STDIN_FILENO, libc::TCSANOW, &self.orig);
        }
    }
    pub fn resize_check(&mut self) -> bool {
        let (w, h) = size();
        if w != self.w || h != self.h {
            self.w = w; self.h = h;
            stdout_write("\x1b[2J");
            true
        } else { false }
    }
    /// Nonblocking read of up to 64 bytes of available input.
    pub fn read_input(&self, buf: &mut Vec<u8>) -> bool {
        let mut tmp = [0u8; 64];
        let mut got = false;
        unsafe {
            let mut pfd = libc::pollfd { fd: libc::STDIN_FILENO, events: libc::POLLIN, revents: 0 };
            while libc::poll(&mut pfd, 1, 0) > 0 && (pfd.revents & libc::POLLIN) != 0 {
                let n = libc::read(libc::STDIN_FILENO, tmp.as_mut_ptr() as *mut libc::c_void, tmp.len());
                if n <= 0 { break; }
                buf.extend_from_slice(&tmp[..n as usize]);
                got = true;
                pfd.revents = 0;
            }
        }
        got
    }
    pub fn write_raw(&self, s: &str) {
        let _ = std::io::stdout().as_raw_fd();
        stdout_write(s);
    }
}

impl Drop for Term {
    fn drop(&mut self) { self.restore(); }
}

pub fn size() -> (usize, usize) {
    unsafe {
        let mut ws: libc::winsize = std::mem::zeroed();
        if libc::ioctl(libc::STDOUT_FILENO, libc::TIOCGWINSZ, &mut ws) == 0 && ws.ws_col > 0 {
            (ws.ws_col as usize, ws.ws_row as usize)
        } else { (120, 40) }
    }
}

pub fn sleep_ms(ms: u64) {
    std::thread::sleep(std::time::Duration::from_millis(ms));
}
