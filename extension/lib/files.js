import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const MAX_BYTES = 64 * 1024;

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');

export async function readSmallText(file, cancellable) {
    const info = await file.query_info_async(
        'standard::type,standard::size', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable);
    if (info.get_file_type() !== Gio.FileType.REGULAR || info.get_size() > MAX_BYTES) {
        return null;
    }
    const [contents] = await file.load_contents_async(cancellable);
    return new TextDecoder().decode(contents);
}

export async function isRealFolder(file, cancellable) {
    try {
        const info = await file.query_info_async(
            'standard::type', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, GLib.PRIORITY_DEFAULT, cancellable);
        return info.get_file_type() === Gio.FileType.DIRECTORY;
    } catch (error) {
        return false;
    }
}
