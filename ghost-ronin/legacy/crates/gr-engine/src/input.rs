//! Unified input: terminal key sequences and gamepads (XYAB layout).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Action {
    Up, Down, Left, Right,
    Light, Heavy, Dodge, Guard, Interact, Spirit, Pause, Confirm, Back,
    MenuUp, MenuDown, MenuLeft, MenuRight,
}

#[derive(Clone, Debug, Default)]
pub struct InputState {
    pub held: [bool; 20],
    pub pressed: [bool; 20],
    /// Terminal key events have no key-up: a press keeps the action held this long.
    pub repeat: [f32; 20],
    pub quit: bool,
    /// Raw key buffer for menuing/text.
    pub text: Vec<u8>,
}

pub const ACTIONS: [Action; 17] = [
    Action::Up, Action::Down, Action::Left, Action::Right,
    Action::Light, Action::Heavy, Action::Dodge, Action::Guard, Action::Interact,
    Action::Spirit, Action::Pause, Action::Confirm, Action::Back,
    Action::MenuUp, Action::MenuDown, Action::MenuLeft, Action::MenuRight,
];

pub fn idx(a: Action) -> usize { ACTIONS.iter().position(|x| *x == a).unwrap() }

impl InputState {
    pub fn begin_frame(&mut self) {
        self.pressed = [false; 20];
        self.text.clear();
    }
    pub fn set(&mut self, a: Action, down: bool) {
        let i = idx(a);
        if down {
            if !self.held[i] { self.pressed[i] = true; }
            self.repeat[i] = 0.16;
        }
        self.held[i] = down;
    }
    /// Apply an externally-held (gamepad) action: refreshes the hold timer each frame.
    pub fn hold(&mut self, a: Action, down: bool) {
        let i = idx(a);
        if down { self.set(a, true); } else if self.held[i] && self.repeat[i] <= 0.0 { self.held[i] = false; }
    }
    pub fn tick(&mut self, dt: f32) {
        for i in 0..20 {
            if self.held[i] {
                self.repeat[i] -= dt;
                if self.repeat[i] <= 0.0 { self.held[i] = false; }
            }
        }
    }
    pub fn down(&self, a: Action) -> bool { self.held[idx(a)] }
    pub fn hit(&self, a: Action) -> bool { self.pressed[idx(a)] }
    pub fn axis(&self) -> (f32, f32) {
        let mut x = 0.0; let mut y = 0.0;
        if self.down(Action::Left) { x -= 1.0; }
        if self.down(Action::Right) { x += 1.0; }
        if self.down(Action::Up) { y -= 1.0; }
        if self.down(Action::Down) { y += 1.0; }
        (x, y)
    }

    /// Feed raw terminal bytes. Returns true if any key was consumed.
    pub fn feed_bytes(&mut self, bytes: &[u8]) {
        let mut i = 0;
        while i < bytes.len() {
            let b = bytes[i];
            if b == 0x1b {
                // escape sequence
                if i + 2 < bytes.len() && bytes[i + 1] == b'[' {
                    let code = bytes[i + 2];
                    match code {
                        b'A' => self.press(Action::Up),
                        b'B' => self.press(Action::Down),
                        b'C' => self.press(Action::Right),
                        b'D' => self.press(Action::Left),
                        _ => {}
                    }
                    i += 3;
                    continue;
                } else if i + 1 < bytes.len() && bytes[i + 1] == b'O' {
                    if i + 2 < bytes.len() {
                        match bytes[i + 2] {
                            b'A' => self.press(Action::Up),
                            b'B' => self.press(Action::Down),
                            b'C' => self.press(Action::Right),
                            b'D' => self.press(Action::Left),
                            _ => {}
                        }
                    }
                    i += 3; continue;
                } else {
                    self.press_once(Action::Pause);
                    self.press_once(Action::Back);
                    i += 1; continue;
                }
            }
            self.text.push(b);
            match b {
                b'w' | b'W' => self.press(Action::Up),
                b's' | b'S' => self.press(Action::Down),
                b'a' | b'A' => self.press(Action::Left),
                b'd' | b'D' => self.press(Action::Right),
                b'j' | b'J' | b' ' => self.press(Action::Light),
                b'k' | b'K' => self.press(Action::Heavy),
                b'l' | b'L' | b'x' => self.press(Action::Dodge),
                b'g' | b'G' | b'h' | b'H' => self.press(Action::Guard),
                b'e' | b'E' | b'\r' | b'\n' => self.press(Action::Interact),
                b'f' | b'F' => self.press(Action::Spirit),
                b'p' | b'P' => self.press_once(Action::Pause),
                b'\t' => self.press(Action::Confirm),
                b'1' | b'2' | b'3' => {}
                b'q' | b'Q' | b'\x7f' => self.press(Action::Back),
                b'\x03' => self.quit = true,
                _ => {}
            }
            i += 1;
        }
    }
    fn press(&mut self, a: Action) { self.set(a, true); }
    fn press_once(&mut self, a: Action) {
        let i = idx(a);
        if !self.held[i] { self.pressed[i] = true; }
    }
}

/// Gamepad backend. Linux reads the raw joystick device; other platforms: keyboard only.
pub struct Gamepad {
    #[cfg(target_os = "linux")]
    file: Option<std::fs::File>,
    #[cfg(target_os = "linux")]
    buf: Vec<u8>,
    btn: [bool; 16],
    ax: (i16, i16),
}

impl Gamepad {
    pub fn open() -> Self {
        #[cfg(target_os = "linux")]
        {
            let path = std::env::var("GR_JOYSTICK").unwrap_or_else(|_| "/dev/input/js0".to_string());
            let file = std::fs::OpenOptions::new().read(true).open(&path).ok();
            Self { file, buf: Vec::new(), btn: [false; 16], ax: (0, 0) }
        }
        #[cfg(not(target_os = "linux"))]
        { Self { btn: [false; 16], ax: (0, 0) } }
    }
    pub fn poll(&mut self, input: &mut InputState) {
        #[cfg(target_os = "linux")]
        {
            use std::io::Read;
            if let Some(f) = self.file.as_mut() {
                let mut tmp = [0u8; 64];
                if let Ok(n) = f.read(&mut tmp) {
                    self.buf.extend_from_slice(&tmp[..n]);
                }
                while self.buf.len() >= 8 {
                    let ev: Vec<u8> = self.buf.drain(..8).collect();
                    let val = i16::from_le_bytes([ev[4], ev[5]]);
                    let typ = ev[6];
                    let num = ev[7] as usize;
                    match typ {
                        2 => match num { 0 => self.ax.0 = val, 1 => self.ax.1 = val, _ => {} }
                        1 if num < 16 => self.btn[num] = val != 0,
                        _ => {}
                    }
                }
            }
        }
        // apply persistent pad state (no key-up events on terminals; gamepad state is level-based)
        let (x, y) = self.ax;
        input.hold(Action::Left, x < -16000);
        input.hold(Action::Right, x > 16000);
        input.hold(Action::Up, y < -16000);
        input.hold(Action::Down, y > 16000);
        // XYAB (xbox naming): 0=A,1=B,2=X,3=Y
        input.hold(Action::Light, self.btn[0]);
        input.hold(Action::Confirm, self.btn[0]);
        input.hold(Action::Dodge, self.btn[1]);
        input.hold(Action::Back, self.btn[1]);
        input.hold(Action::Heavy, self.btn[2]);
        input.hold(Action::Interact, self.btn[3]);
        input.hold(Action::Guard, self.btn[4] || self.btn[6]);
        input.hold(Action::Spirit, self.btn[5] || self.btn[7]);
        input.hold(Action::Pause, self.btn[9]);
        input.hold(Action::MenuUp, self.btn[10]);
        input.hold(Action::MenuDown, self.btn[11]);
    }
}
