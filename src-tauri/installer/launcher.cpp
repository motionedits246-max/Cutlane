#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <commctrl.h>
#include <objbase.h>
#include <gdiplus.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <windowsx.h>

#include <algorithm>
#include <array>
#include <atomic>
#include <filesystem>
#include <fstream>
#include <memory>
#include <string>
#include <thread>

namespace {
constexpr wchar_t windowClass[] = L"CutlaneSetup";
constexpr int windowWidth = 804;
constexpr int windowHeight = 566;
constexpr UINT finishedMessage = WM_APP + 1;
constexpr UINT_PTR progressTimer = 1;
enum Control : int { locationId = 101, browseId, installId, shortcutId, minimizeId, closeId };
enum class Stage { ready, installing, complete, failed };

constexpr COLORREF base = RGB(19, 23, 28);
constexpr COLORREF chrome = RGB(25, 30, 35);
constexpr COLORREF field = RGB(28, 34, 41);
constexpr COLORREF line = RGB(58, 68, 77);
constexpr COLORREF textColor = RGB(241, 245, 242);
constexpr COLORREF muted = RGB(173, 185, 194);
constexpr COLORREF mint = RGB(151, 235, 207);
constexpr COLORREF gold = RGB(255, 217, 149);

struct Handle {
    HANDLE value;
    ~Handle() { if (value && value != INVALID_HANDLE_VALUE) CloseHandle(value); }
};

HGLOBAL resource(HINSTANCE instance, int id, DWORD& size) {
    auto found = FindResourceW(instance, MAKEINTRESOURCEW(id), RT_RCDATA);
    size = found ? SizeofResource(instance, found) : 0;
    return found ? LoadResource(instance, found) : nullptr;
}

constexpr ULONGLONG slideDuration = 4000;
constexpr ULONGLONG fadeDuration = 440;
constexpr std::size_t slideCount = 5;

struct Banner {
    IStream* stream{};
    std::unique_ptr<Gdiplus::Image> image;
    ~Banner() {
        image.reset();
        if (stream) stream->Release();
    }
    void load(HINSTANCE module, int id) {
        DWORD bytes{};
        const auto resourceBytes = static_cast<const BYTE*>(LockResource(resource(module, id, bytes)));
        if (resourceBytes && bytes) {
            stream = SHCreateMemStream(resourceBytes, bytes);
            if (stream) image.reset(Gdiplus::Image::FromStream(stream));
        }
    }
    bool ready() const {
        return image && image->GetLastStatus() == Gdiplus::Ok && image->GetWidth() && image->GetHeight();
    }
};

struct BannerFrame { std::size_t from, to; float alpha; };

BannerFrame carouselFrame(ULONGLONG time, bool animate) {
    const auto step = time / slideDuration;
    const auto index = static_cast<std::size_t>(step % slideCount);
    const auto phase = time % slideDuration;
    if (!animate || !step || phase >= fadeDuration) return {index, index, 1.0f};
    auto alpha = static_cast<float>(phase) / static_cast<float>(fadeDuration);
    alpha = alpha * alpha * (3.0f - 2.0f * alpha);
    return {(index + slideCount - 1) % slideCount, index, alpha};
}

struct BannerDeck {
    std::array<Banner, slideCount> cards;
    void load(HINSTANCE module) {
        for (std::size_t i = 0; i < slideCount; ++i) cards[i].load(module, 101 + static_cast<int>(i));
    }
    bool paint(Gdiplus::Graphics& graphics, const Gdiplus::RectF& dest, BannerFrame frame) const {
        const auto& previous = cards[frame.from].ready() ? cards[frame.from] : cards[0];
        const auto& next = cards[frame.to].ready() ? cards[frame.to] : cards[0];
        graphics.SetInterpolationMode(Gdiplus::InterpolationModeHighQualityBicubic);
        auto draw = [&](const Banner& card, const Gdiplus::ImageAttributes* attributes) {
            if (!card.ready()) return false;
            const auto width = static_cast<float>(card.image->GetWidth());
            const auto height = static_cast<float>(card.image->GetHeight());
            const auto ratio = dest.Width / dest.Height;
            const auto cropWidth = std::min(width, height * ratio);
            const auto cropHeight = std::min(height, width / ratio);
            return graphics.DrawImage(card.image.get(), dest, (width - cropWidth) * .5f,
                (height - cropHeight) * .5f, cropWidth, cropHeight, Gdiplus::UnitPixel, attributes) == Gdiplus::Ok;
        };
        if (&previous == &next || frame.alpha >= 1.0f || !previous.ready()) return draw(next, nullptr);
        if (!draw(previous, nullptr)) return draw(next, nullptr);
        if (frame.alpha <= 0.0f) return true;
        Gdiplus::ColorMatrix matrix = {{
            {1,0,0,0,0}, {0,1,0,0,0}, {0,0,1,0,0}, {0,0,0,frame.alpha,0}, {0,0,0,0,1}
        }};
        Gdiplus::ImageAttributes attributes;
        attributes.SetColorMatrix(&matrix);
        return draw(next, &attributes);
    }
};

int verifyCarousel(HINSTANCE instance) {
    BannerDeck deck;
    deck.load(instance);
    if (!std::all_of(deck.cards.begin(), deck.cards.end(), [](const Banner& card) { return card.ready(); })) return 2;
    using Pixels = std::array<Gdiplus::ARGB, 12>;
    auto sample = [&](ULONGLONG time, bool animate, Pixels& result) {
        Gdiplus::Bitmap canvas(772, 346, PixelFormat32bppARGB);
        {
            Gdiplus::Graphics graphics(&canvas);
            if (!deck.paint(graphics, Gdiplus::RectF(0, 0, 772, 346), carouselFrame(time, animate))) return false;
        }
        for (std::size_t i = 0; i < result.size(); ++i) {
            Gdiplus::Color color;
            if (canvas.GetPixel(60 + 200 * static_cast<int>(i % 4), 65 + 105 * static_cast<int>(i / 4), &color) != Gdiplus::Ok) return false;
            result[i] = color.GetValue();
        }
        return true;
    };
    std::array<Pixels, slideCount> slides{};
    for (std::size_t i = 0; i < slideCount; ++i) {
        if (!sample(i * slideDuration + fadeDuration, true, slides[i])) return 3;
        for (std::size_t j = 0; j < i; ++j) if (slides[i] == slides[j]) return 4;
    }
    Pixels atStart{}, between{}, noAnimation{}, loop{};
    if (!sample(slideDuration, true, atStart) || atStart != slides[0] ||
        !sample(slideDuration + fadeDuration / 2, true, between) || between == slides[0] || between == slides[1] ||
        !sample(slideDuration, false, noAnimation) || noAnimation != slides[1] ||
        !sample(slideCount * slideDuration + fadeDuration, true, loop) || loop != slides[0]) return 5;
    return 0;
}

std::wstring registeredFolder() {
    wchar_t path[32768]{};
    DWORD bytes = sizeof(path);
    if (RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Cutlane",
                     L"InstallLocation", RRF_RT_REG_SZ, nullptr, path, &bytes) == ERROR_SUCCESS) {
        std::wstring folder(path);
        if (folder.size() > 2 && folder.front() == L'"' && folder.back() == L'"')
            folder = folder.substr(1, folder.size() - 2);
        if (!folder.empty()) return folder;
    }
    return L"";
}

std::wstring defaultFolder() {
    wchar_t path[MAX_PATH]{};
    if (GetEnvironmentVariableW(L"LOCALAPPDATA", path, ARRAYSIZE(path)))
        return std::wstring(path) + L"\\Cutlane";
    return L"";
}

struct WorkingFolder {
    std::filesystem::path path;

    WorkingFolder() {
        GUID id{};
        wchar_t name[40]{};
        if (FAILED(CoCreateGuid(&id)) || !StringFromGUID2(id, name, ARRAYSIZE(name))) return;
        auto temp = std::filesystem::temp_directory_path() / (std::wstring(L"CutlaneSetup-") + name);
        if (std::filesystem::create_directory(temp)) path = std::move(temp);
    }
    ~WorkingFolder() {
        if (path.empty()) return;
        std::error_code error;
        std::filesystem::remove_all(path, error);
    }
};

DWORD runPayload(HINSTANCE instance, std::wstring arguments, bool shortcut,
                 const std::filesystem::path& location, std::atomic<int>& progress, bool remove = false) {
    try {
        WorkingFolder folder;
        if (folder.path.empty()) return ERROR_CANNOT_MAKE;
        auto payload = folder.path / L"setup.exe";
        auto events = folder.path / L"progress.txt";
        if (remove) {
            if (!CopyFileW((location / L"uninstall.exe").c_str(), payload.c_str(), TRUE))
                return GetLastError();
            progress = 8;
        } else {
            DWORD size{};
            auto data = static_cast<const BYTE*>(LockResource(resource(instance, 100, size)));
            if (!data || !size) return ERROR_RESOURCE_DATA_NOT_FOUND;
            Handle file{CreateFileW(payload.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_NEW,
                                    FILE_ATTRIBUTE_NORMAL, nullptr)};
            if (file.value == INVALID_HANDLE_VALUE) return GetLastError();
            for (DWORD offset = 0; offset < size;) {
                DWORD length = std::min<DWORD>(size - offset, 1024 * 1024);
                DWORD count{};
                if (!WriteFile(file.value, data + offset, length, &count, nullptr) || count != length)
                    return ERROR_WRITE_FAULT;
                offset += count;
                progress = static_cast<int>(offset * 8ULL / size);
            }
        }
        if (!SetEnvironmentVariableW(L"CUTLANE_SETUP_PROGRESS", events.c_str()) ||
            !SetEnvironmentVariableW(L"CUTLANE_SETUP_DESKTOP", shortcut ? L"1" : L"0"))
            return GetLastError();

        std::wstring command = L"\"" + payload.wstring() + L"\" " + arguments;
        // NSIS reads the rest of the command line as the final install or uninstall path.
        // The uninstaller is already in a temp folder, so _?= keeps it in this process.
        if (!location.empty()) command += (remove ? L" _?=" : L" /D=") + location.wstring();
        STARTUPINFOW startup{sizeof(startup)};
        PROCESS_INFORMATION process{};
        BOOL created = CreateProcessW(payload.c_str(), command.data(), nullptr, nullptr, FALSE,
                                      CREATE_NO_WINDOW, nullptr, folder.path.c_str(), &startup, &process);
        DWORD error = created ? ERROR_SUCCESS : GetLastError();
        SetEnvironmentVariableW(L"CUTLANE_SETUP_PROGRESS", nullptr);
        SetEnvironmentVariableW(L"CUTLANE_SETUP_DESKTOP", nullptr);
        if (!created) return error;
        Handle child{process.hProcess};
        Handle thread{process.hThread};
        while (true) {
            {
                std::ifstream input(events);
                for (int value; input >> value;)
                    if (value >= 8 && value <= 99 && value > progress.load()) progress = value;
            }
            DWORD status = WaitForSingleObject(child.value, 90);
            if (status == WAIT_OBJECT_0) break;
            if (status == WAIT_FAILED) return GetLastError();
        }
        DWORD result{};
        if (!GetExitCodeProcess(child.value, &result)) return GetLastError();
        if (!result) progress = 100;
        return result;
    } catch (const std::exception&) {
        return ERROR_INSTALL_FAILURE;
    }
}

struct Setup {
    HINSTANCE instance;
    HWND window{}, location{}, install{}, browse{}, shortcut{}, close{};
    HICON icon{};
    HFONT regular{}, button{}, hero{}, subtitle{}, smallFont{};
    HBRUSH editBrush{};
    BannerDeck banners;
    ULONGLONG carouselStarted{};
    BannerFrame shownBanner{0, 0, 1.0f};
    bool fadeBanners = true;
    std::atomic<int> progress{0};
    int shownProgress = -1;
    int dpi = 96;
    Stage stage = Stage::ready;
    bool desktopShortcut = true;
    bool maintenance = false;
    bool updating;
    bool confirmRemoval = false;
    bool canUninstall = false;
    std::filesystem::path target;
    std::wstring message = L"Ready to install";

    Setup(HINSTANCE module, bool update) : instance(module), updating(update) {}
    ~Setup() {
        for (HFONT font : {regular, button, hero, subtitle, smallFont}) if (font) DeleteObject(font);
        if (editBrush) DeleteObject(editBrush);
        if (icon) DestroyIcon(icon);
    }

    int px(int value) const { return MulDiv(value, dpi, 96); }
    RECT rect(int x, int y, int w, int h) const { return {px(x), px(y), px(x + w), px(y + h)}; }

    HFONT font(int pixels, int weight) const {
        return CreateFontW(-px(pixels), 0, 0, 0, weight, FALSE, FALSE, FALSE,
                           DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                           CLEARTYPE_QUALITY, DEFAULT_PITCH, L"Segoe UI");
    }

    void fill(HDC dc, RECT area, COLORREF color, int radius = 0) const {
        HBRUSH brush = CreateSolidBrush(color);
        if (radius) {
            auto oldBrush = SelectObject(dc, brush);
            auto oldPen = SelectObject(dc, GetStockObject(NULL_PEN));
            RoundRect(dc, area.left, area.top, area.right, area.bottom, px(radius), px(radius));
            SelectObject(dc, oldPen);
            SelectObject(dc, oldBrush);
        } else FillRect(dc, &area, brush);
        DeleteObject(brush);
    }

    void label(HDC dc, const wchar_t* value, RECT area, HFONT type, COLORREF color,
               UINT flags = DT_LEFT | DT_VCENTER | DT_SINGLELINE) const {
        auto previous = SelectObject(dc, type);
        SetTextColor(dc, color);
        SetBkMode(dc, TRANSPARENT);
        DrawTextW(dc, value, -1, &area, flags | DT_NOPREFIX);
        SelectObject(dc, previous);
    }

    void paint(HDC dc) const {
        fill(dc, rect(0, 0, windowWidth, windowHeight), base);
        fill(dc, rect(0, 0, windowWidth, 38), chrome);
        fill(dc, rect(0, 37, windowWidth, 1), line);
        if (icon) DrawIconEx(dc, px(16), px(10), icon, px(18), px(18), 0, nullptr, DI_NORMAL);
        label(dc, L"Cutlane Setup", rect(42, 0, 420, 37), button, textColor);

        fill(dc, rect(16, 50, 772, 346), RGB(10, 26, 31));
        {
            const Gdiplus::RectF dest(float(px(16)), float(px(50)), float(px(772)), float(px(346)));
            Gdiplus::Graphics graphics(dc);
            if (!banners.paint(graphics, dest, shownBanner)) {
                label(dc, L"Cutlane", rect(63, 168, 350, 83), hero, textColor);
            }
        }
        // Keep the original labels on the steady cover, never over a tip.
        if (shownBanner.to == 0 && shownBanner.alpha >= 1.0f) {
            fill(dc, rect(68, 172, 30, 3), gold);
            label(dc, L"Video editor for Windows", rect(68, 248, 290, 28), subtitle, mint);
        }

        COLORREF status = stage == Stage::failed ? RGB(255, 161, 149) : muted;
        label(dc, message.c_str(), rect(17, 408, 694, 26), regular, status);
        auto percent = std::to_wstring(progress.load()) + L"%";
        label(dc, percent.c_str(), rect(717, 408, 70, 26), button, textColor,
              DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        fill(dc, rect(17, 437, 770, 8), line, 8);
        int length = (770 * progress.load()) / 100;
        if (length) fill(dc, rect(17, 437, std::max(3, length), 8), mint, 8);
        fill(dc, rect(17, 459, 770, 1), RGB(45, 54, 63));
        label(dc, maintenance ? L"Installed location" : L"Install location",
              rect(18, 469, 220, 19), smallFont, muted);
        fill(dc, rect(17, 493, 514, 34), line, 8);
        fill(dc, rect(18, 494, 512, 32), field, 7);
    }

    void ownerDraw(const DRAWITEMSTRUCT& item) const {
        HDC dc = item.hDC;
        RECT box = item.rcItem;
        POINT cursor{};
        GetCursorPos(&cursor);
        ScreenToClient(item.hwndItem, &cursor);
        const bool disabled = (item.itemState & ODS_DISABLED) != 0;
        const bool pressed = (item.itemState & ODS_SELECTED) != 0;
        const bool hot = PtInRect(&box, cursor) != FALSE;
        COLORREF color = disabled ? RGB(109, 121, 130) : textColor;
        if (item.CtlID == installId || item.CtlID == browseId) {
            bool primary = item.CtlID == installId;
            COLORREF surface = primary && !disabled
                ? (confirmRemoval
                    ? (hot ? RGB(255, 184, 170) : RGB(255, 159, 146))
                    : pressed ? RGB(236, 191, 115) : hot ? RGB(255, 231, 183) : gold)
                : (hot && !disabled ? RGB(47, 58, 66) : field);
            fill(dc, box, base);
            fill(dc, box, primary ? surface : line, 9);
            InflateRect(&box, -1, -1);
            fill(dc, box, surface, 8);
            wchar_t caption[64]{};
            GetWindowTextW(item.hwndItem, caption, ARRAYSIZE(caption));
            label(dc, caption, box, button, primary && !disabled ? RGB(35, 28, 19) : color,
                  DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        } else if (item.CtlID == shortcutId) {
            fill(dc, box, base);
            RECT indicator = rect(1, 5, 15, 15);
            fill(dc, indicator, desktopShortcut ? mint : line, 4);
            if (desktopShortcut) {
                HPEN pen = CreatePen(PS_SOLID, px(2), RGB(13, 44, 33));
                HGDIOBJ old = SelectObject(dc, pen);
                MoveToEx(dc, px(4), px(12), nullptr);
                LineTo(dc, px(7), px(15));
                LineTo(dc, px(13), px(8));
                SelectObject(dc, old);
                DeleteObject(pen);
            }
            label(dc, L"Create a desktop shortcut", rect(25, 0, 240, 24), smallFont, color);
        } else {
            fill(dc, box, !disabled && hot ?
                (item.CtlID == closeId ? RGB(119, 49, 47) : RGB(44, 53, 61)) : chrome);
            HPEN pen = CreatePen(PS_SOLID, std::max(1, px(1)), color);
            HGDIOBJ old = SelectObject(dc, pen);
            int x = box.right / 2, y = box.bottom / 2, half = px(4);
            if (item.CtlID == closeId) {
                MoveToEx(dc, x - half, y - half, nullptr); LineTo(dc, x + half + 1, y + half + 1);
                MoveToEx(dc, x + half, y - half, nullptr); LineTo(dc, x - half - 1, y + half + 1);
            } else {
                MoveToEx(dc, x - half, y + px(2), nullptr); LineTo(dc, x + half + 1, y + px(2));
            }
            SelectObject(dc, old);
            DeleteObject(pen);
        }
        if (item.itemState & ODS_FOCUS) {
            InflateRect(&box, -px(3), -px(3));
            DrawFocusRect(dc, &box);
        }
    }

    void chooseFolder() {
        IFileDialog* dialog{};
        if (FAILED(CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&dialog))))
            return;
        dialog->SetOptions(FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR);
        dialog->SetTitle(L"Choose the Cutlane install location");
        if (SUCCEEDED(dialog->Show(window))) {
            IShellItem* chosen{};
            if (SUCCEEDED(dialog->GetResult(&chosen))) {
                wchar_t* value{};
                if (SUCCEEDED(chosen->GetDisplayName(SIGDN_FILESYSPATH, &value))) {
                    SetWindowTextW(location, value);
                    CoTaskMemFree(value);
                }
                chosen->Release();
            }
        }
        dialog->Release();
    }

    void secondaryAction() {
        if (updating || stage == Stage::installing || stage == Stage::complete) return;
        if (!maintenance) {
            chooseFolder();
            return;
        }
        if (!canUninstall) return;
        confirmRemoval = !confirmRemoval;
        stage = Stage::ready;
        message = confirmRemoval
            ? L"Remove Cutlane from this PC? Projects and drafts will be kept."
            : L"Cutlane is already installed. Choose Repair or Uninstall.";
        SetWindowTextW(browse, confirmRemoval ? L"Keep" : L"Uninstall");
        SetWindowTextW(install, confirmRemoval ? L"Uninstall Cutlane" : L"Repair Cutlane");
        EnableWindow(shortcut, !confirmRemoval);
        if (confirmRemoval) SetFocus(browse);
        redraw();
    }

    void start() {
        if (stage == Stage::installing) return;
        if (stage == Stage::complete) {
            if (confirmRemoval) {
                DestroyWindow(window);
                return;
            }
            if (reinterpret_cast<INT_PTR>(ShellExecuteW(window, L"open", (target / L"cutlane.exe").c_str(),
                    nullptr, target.c_str(), SW_SHOWNORMAL)) > 32) DestroyWindow(window);
            else {
                message = L"Windows could not open Cutlane.";
                redraw();
            }
            return;
        }
        int count = GetWindowTextLengthW(location);
        std::wstring path(count + 1, L'\0');
        path.resize(GetWindowTextW(location, path.data(), count + 1));
        target = std::filesystem::path(path).lexically_normal();
        if (!target.is_absolute() || target.relative_path().empty() || target == target.root_path()) {
            message = L"Choose an installation folder on a drive.";
            stage = Stage::failed;
            redraw();
            SetFocus(location);
            return;
        }
        stage = Stage::installing;
        progress = 0;
        shownProgress = -1;
        message = confirmRemoval ? L"Preparing to uninstall Cutlane"
            : updating ? L"Preparing the Cutlane update" : L"Preparing installation";
        EnableWindow(location, FALSE);
        EnableWindow(browse, FALSE);
        EnableWindow(shortcut, FALSE);
        EnableWindow(install, FALSE);
        EnableWindow(close, FALSE);
        SetWindowTextW(install, confirmRemoval ? L"Uninstalling…" : updating ? L"Updating…"
            : maintenance ? L"Repairing…" : L"Installing…");
        carouselStarted = GetTickCount64();
        shownBanner = {0, 0, 1.0f};
        SetTimer(window, progressTimer, 33, nullptr);
        redraw();
        try {
            std::thread([this] {
                DWORD code = runPayload(instance, updating ? L"/S /UPDATE" : L"/S",
                                        desktopShortcut, target, progress, confirmRemoval);
                PostMessageW(window, finishedMessage, code, 0);
            }).detach();
        } catch (const std::exception&) {
            finish(ERROR_NOT_ENOUGH_MEMORY);
        }
    }

    void finish(DWORD code) {
        KillTimer(window, progressTimer);
        shownBanner = {0, 0, 1.0f};
        stage = code ? Stage::failed : Stage::complete;
        if (!code) message = confirmRemoval ? L"Cutlane has been uninstalled. Projects and drafts were kept."
            : updating ? L"Cutlane has been updated"
            : maintenance ? L"Cutlane has been repaired" : L"Cutlane is installed";
        else {
            const wchar_t* action = confirmRemoval ? L"Uninstall" : updating ? L"Update"
                : maintenance ? L"Repair" : L"Installation";
            message = std::wstring(action) + L" failed (code " + std::to_wstring(code) + L"). Check the location and try again.";
        }
        EnableWindow(close, TRUE);
        EnableWindow(install, TRUE);
        EnableWindow(location, code && !maintenance);
        EnableWindow(browse, code && !updating && (!maintenance || canUninstall));
        EnableWindow(shortcut, code && !confirmRemoval);
        SetWindowTextW(install, code ? L"Try again" : confirmRemoval ? L"Close setup" : L"Open Cutlane");
        SetFocus(install);
        redraw();
    }

    void redraw() const { InvalidateRect(window, nullptr, FALSE); }
};

LRESULT CALLBACK watchMouse(HWND button, UINT msg, WPARAM w, LPARAM l, UINT_PTR, DWORD_PTR) {
    if (msg == WM_MOUSEMOVE) {
        TRACKMOUSEEVENT tracking{sizeof(tracking), TME_LEAVE, button, 0};
        TrackMouseEvent(&tracking);
        InvalidateRect(button, nullptr, FALSE);
    } else if (msg == WM_MOUSELEAVE) InvalidateRect(button, nullptr, FALSE);
    else if (msg == WM_NCDESTROY) RemoveWindowSubclass(button, watchMouse, 1);
    return DefSubclassProc(button, msg, w, l);
}

LRESULT CALLBACK dispatch(HWND window, UINT msg, WPARAM w, LPARAM l) {
    auto state = reinterpret_cast<Setup*>(GetWindowLongPtrW(window, GWLP_USERDATA));
    if (msg == WM_NCCREATE) {
        state = static_cast<Setup*>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams);
        state->window = window;
        SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(state));
    }
    if (!state) return DefWindowProcW(window, msg, w, l);

    switch (msg) {
    case WM_CREATE: {
        auto create = [&](const wchar_t* kind, const wchar_t* value, int id, DWORD style,
                          int x, int y, int width, int height) {
            return CreateWindowExW(0, kind, value, WS_CHILD | WS_VISIBLE | style,
                state->px(x), state->px(y), state->px(width), state->px(height), window,
                reinterpret_cast<HMENU>(static_cast<INT_PTR>(id)), state->instance, nullptr);
        };
        auto control = [&](const wchar_t* value, int id, int x, int y, int width, int height) {
            HWND item = create(L"BUTTON", value, id, BS_OWNERDRAW | WS_TABSTOP, x, y, width, height);
            SetWindowSubclass(item, watchMouse, 1, 0);
            return item;
        };
        state->regular = state->font(14, FW_NORMAL);
        state->button = state->font(14, FW_SEMIBOLD);
        state->hero = state->font(69, FW_BOLD);
        state->subtitle = state->font(17, FW_SEMIBOLD);
        state->smallFont = state->font(13, FW_NORMAL);
        state->editBrush = CreateSolidBrush(field);
        state->icon = static_cast<HICON>(LoadImageW(state->instance, MAKEINTRESOURCEW(1), IMAGE_ICON,
                                    state->px(24), state->px(24), LR_DEFAULTCOLOR));
        state->banners.load(state->instance);
        BOOL clientAnimation = TRUE;
        if (SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &clientAnimation, 0))
            state->fadeBanners = clientAnimation != FALSE;
        const auto installed = registeredFolder();
        if (!installed.empty()) {
            std::filesystem::path existing(installed);
            std::error_code error;
            state->canUninstall = std::filesystem::is_regular_file(existing / L"uninstall.exe", error);
            state->maintenance = state->canUninstall || std::filesystem::is_regular_file(existing / L"cutlane.exe", error);
        }
        state->updating = state->updating && state->maintenance;
        if (state->maintenance) {
            state->message = state->updating ? L"Ready to update Cutlane."
                : state->canUninstall ? L"Cutlane is already installed. Choose Repair or Uninstall."
                : L"Cutlane is already installed. Repair it to restore the uninstaller.";
            wchar_t desktop[MAX_PATH]{};
            if (SUCCEEDED(SHGetFolderPathW(nullptr, CSIDL_DESKTOPDIRECTORY, nullptr, SHGFP_TYPE_CURRENT, desktop))) {
                std::error_code error;
                state->desktopShortcut = std::filesystem::is_regular_file(std::filesystem::path(desktop) / L"Cutlane.lnk", error);
            }
        }
        const auto destination = state->maintenance ? installed : defaultFolder();
        state->location = create(L"EDIT", destination.c_str(), locationId,
            ES_AUTOHSCROLL | WS_TABSTOP | (state->maintenance ? ES_READONLY : 0), 27, 502, 494, 18);
        SendMessageW(state->location, WM_SETFONT, WPARAM(state->regular), 0);
        SendMessageW(state->location, EM_SETLIMITTEXT, MAX_PATH - 25, 0);
        state->browse = control(state->maintenance ? L"Uninstall" : L"Browse…", browseId, 540, 492, 94, 36);
        state->install = control(state->updating ? L"Update Cutlane"
            : state->maintenance ? L"Repair Cutlane" : L"Install Cutlane", installId, 644, 492, 144, 36);
        state->shortcut = control(L"Create a desktop shortcut", shortcutId, 17, 534, 252, 24);
        control(L"Minimize", minimizeId, windowWidth - 80, 0, 40, 37);
        state->close = control(L"Close", closeId, windowWidth - 40, 0, 40, 37);
        if (state->updating) ShowWindow(state->browse, SW_HIDE);
        EnableWindow(state->browse, !state->updating && (!state->maintenance || state->canUninstall));
        return 0;
    }
    case WM_DRAWITEM:
        state->ownerDraw(*reinterpret_cast<const DRAWITEMSTRUCT*>(l));
        return TRUE;
    case WM_CTLCOLOREDIT:
    case WM_CTLCOLORSTATIC:
        SetBkColor(reinterpret_cast<HDC>(w), field);
        SetTextColor(reinterpret_cast<HDC>(w), textColor);
        return reinterpret_cast<LRESULT>(state->editBrush);
    case WM_ERASEBKGND:
        return 1;
    case WM_PRINTCLIENT:
        state->paint(reinterpret_cast<HDC>(w));
        return 0;
    case WM_PAINT: {
        PAINTSTRUCT paint{};
        HDC dc = BeginPaint(window, &paint);
        HDC buffer = CreateCompatibleDC(dc);
        HBITMAP bitmap = CreateCompatibleBitmap(dc, state->px(windowWidth), state->px(windowHeight));
        if (buffer && bitmap) {
            auto old = SelectObject(buffer, bitmap);
            state->paint(buffer);
            BitBlt(dc, 0, 0, state->px(windowWidth), state->px(windowHeight), buffer, 0, 0, SRCCOPY);
            SelectObject(buffer, old);
        } else state->paint(dc);
        if (bitmap) DeleteObject(bitmap);
        if (buffer) DeleteDC(buffer);
        EndPaint(window, &paint);
        return 0;
    }
    case WM_NCHITTEST: {
        POINT pt{GET_X_LPARAM(l), GET_Y_LPARAM(l)};
        ScreenToClient(window, &pt);
        if (pt.y >= 0 && pt.y < state->px(38) && pt.x >= 0 && pt.x < state->px(windowWidth - 80))
            return HTCAPTION;
        return HTCLIENT;
    }
    case WM_COMMAND:
        if (HIWORD(w) != BN_CLICKED) break;
        switch (LOWORD(w)) {
        case browseId: state->secondaryAction(); return 0;
        case installId: state->start(); return 0;
        case shortcutId:
            state->desktopShortcut = !state->desktopShortcut;
            InvalidateRect(state->shortcut, nullptr, FALSE);
            return 0;
        case minimizeId: ShowWindow(window, SW_MINIMIZE); return 0;
        case closeId: SendMessageW(window, WM_CLOSE, 0, 0); return 0;
        }
        break;
    case WM_TIMER: {
        if (w != progressTimer || state->stage != Stage::installing) return 0;
        if (!state->confirmRemoval) {
            const auto frame = carouselFrame(GetTickCount64() - state->carouselStarted, state->fadeBanners);
            auto& shown = state->shownBanner;
            if (frame.from != shown.from || frame.to != shown.to || frame.alpha != shown.alpha) {
                shown = frame;
                if (!IsIconic(window)) {
                    const auto bounds = state->rect(16, 50, 772, 346);
                    InvalidateRect(window, &bounds, FALSE);
                }
            }
        }
        const int current = state->progress.load();
        if (current != state->shownProgress) {
            state->shownProgress = current;
            if (state->confirmRemoval)
                state->message = current >= 85 ? L"Finishing removal" : L"Uninstalling Cutlane";
            else if (state->updating)
                state->message = current >= 88 ? L"Finishing update" : L"Updating Cutlane";
            else if (state->maintenance)
                state->message = current >= 88 ? L"Finishing repair" : L"Repairing Cutlane";
            else
                state->message = current >= 88 ? L"Finishing installation"
                    : current >= 18 ? L"Installing Cutlane"
                    : current >= 8 ? L"Checking Windows components" : L"Preparing installation";
            state->redraw();
        }
        return 0;
    }
    case finishedMessage: state->finish(static_cast<DWORD>(w)); return 0;
    case WM_CLOSE:
        if (state->stage != Stage::installing) DestroyWindow(window);
        return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(window, msg, w, l);
}
} // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, wchar_t* commandLine, int) {
    int count{};
    const auto args = CommandLineToArgvW(GetCommandLineW(), &count);
    bool silent = false;
    bool update = false;
    bool checkCarousel = false;
    for (int i = 1; args && i < count; ++i) {
        silent |= _wcsicmp(args[i], L"/S") == 0 || _wcsicmp(args[i], L"/P") == 0;
        update |= _wcsicmp(args[i], L"/UPDATE") == 0;
        checkCarousel |= _wcsicmp(args[i], L"/CHECK-CAROUSEL") == 0;
    }
    if (args) LocalFree(args);
    if (silent && !checkCarousel) {
        std::atomic<int> progress{0};
        return static_cast<int>(runPayload(instance, commandLine, true, {}, progress));
    }

    HRESULT com = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    Gdiplus::GdiplusStartupInput graphics;
    ULONG_PTR token{};
    Gdiplus::GdiplusStartup(&token, &graphics, nullptr);
    int result = [&] {
        if (checkCarousel) return token ? verifyCarousel(instance) : 1;
        Setup ui(instance, update);
        POINT origin{};
        GetCursorPos(&origin);
        MONITORINFO monitor{sizeof(monitor)};
        if (!GetMonitorInfoW(MonitorFromPoint(origin, MONITOR_DEFAULTTOPRIMARY), &monitor))
            SystemParametersInfoW(SPI_GETWORKAREA, 0, &monitor.rcWork, 0);
        const RECT area = monitor.rcWork;
        ui.dpi = std::min({int(GetDpiForSystem()), MulDiv(area.right - area.left - 24, 96, windowWidth),
                          MulDiv(area.bottom - area.top - 24, 96, windowHeight)});
        WNDCLASSW wc{};
        wc.lpfnWndProc = dispatch;
        wc.hInstance = instance;
        wc.lpszClassName = windowClass;
        wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        wc.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(1));
        if (!RegisterClassW(&wc)) return 1;
        HWND window = CreateWindowExW(WS_EX_APPWINDOW | WS_EX_CONTROLPARENT, windowClass, L"Cutlane Setup",
            WS_POPUP | WS_SYSMENU | WS_MINIMIZEBOX | WS_CLIPCHILDREN,
            area.left + (area.right - area.left - ui.px(windowWidth)) / 2,
            area.top + (area.bottom - area.top - ui.px(windowHeight)) / 2,
            ui.px(windowWidth), ui.px(windowHeight), nullptr, nullptr, instance, &ui);
        if (!window) return 1;
        ShowWindow(window, SW_SHOWNORMAL);
        SetFocus(ui.install);
        MSG message{};
        while (GetMessageW(&message, nullptr, 0, 0) > 0) {
            if (message.message == WM_KEYDOWN && message.wParam == VK_ESCAPE) {
                SendMessageW(window, WM_CLOSE, 0, 0);
                continue;
            }
            if (!IsDialogMessageW(window, &message)) {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
        return static_cast<int>(message.wParam);
    }();
    if (token) Gdiplus::GdiplusShutdown(token);
    if (SUCCEEDED(com)) CoUninitialize();
    return result;
}
