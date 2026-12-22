# Network filtering implementation

Muzix Pro includes an app-scoped request filter in its service worker. It uses a conservative parser for hostname-based network rules from these maintained public subscriptions:

- EasyList: https://easylist.to/easylist/easylist.txt
- EasyPrivacy: https://easylist.to/easylist/easyprivacy.txt
- EasyList/EasyPrivacy fallback mirror: https://github.com/thedoggybrad/easylist-mirror
- AdGuard Tracking Protection: https://filters.adtidy.org/extension/ublock/filters/3.txt

The worker refreshes lists no more often than once per 24 hours, keeps the last known-good cached copy when an update fails, and has a small offline hostname baseline. Only validated hostname-anchored rules and safe hostname-anchored path patterns are accepted; cosmetic filters, scriptlets, arbitrary regular expressions, and site-scoped rules are intentionally not interpreted. The implementation does not execute filter-list code.

The filter data remains subject to the respective publishers' licenses and terms. EasyList-family lists are published under CC BY-SA 3.0; AdGuard filter-list licensing and attribution are documented by AdGuard at https://github.com/AdguardTeam/AdguardFilters.

## Scope and limitations

This is not uBlock Origin and does not provide browser-wide or device-wide request control. A service worker can filter requests made by pages it controls, but it cannot reliably inspect or block requests made inside cross-origin embedded documents (including the internals of YouTube's iframe), other browser tabs, or other apps. It does not implement full ABP/uBlock syntax, cosmetic filtering, scriptlet injection, CNAME uncloaking, dynamic filtering, or a complete malware verdict engine. Browser support, service-worker availability, filter-list CORS headers, and platform lifecycle behavior affect coverage. The offline baseline is a fallback, not a complete threat-intelligence feed.

No security system can guarantee that every ad, tracker, or malicious request is blocked. This feature should be treated as an additional privacy layer, not a substitute for browser protections, OS updates, or careful handling of links and files.
