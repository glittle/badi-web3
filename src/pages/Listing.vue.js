import messages from '../scripts/messages'
import badi from '../scripts/badiCalc'
import * as shared from '../scripts/shared'
import storage from '../scripts/storage'
import dateLinksInfo from '../assets/datelinks.json'

import cloneDeep from 'lodash/cloneDeep'

var linkCompareOptions = { sensitivity: 'base' }

function dateLinkText(item) {
    return String(item && item.desc || '').replace(/<[^>]*>/g, '').trim()
}

function isVideoUrl(url) {
    return /(?:youtube\.com|youtu\.be|player\.vimeo\.com|vimeo\.com)/i.test(String(url || ''))
}

function keptLinkIcon(item) {
    var icon = String(item && item.icon || '')
    return icon.indexOf('pdf.png') !== -1
        || icon.indexOf('DOC.gif') !== -1
        || icon.indexOf('divider.png') !== -1
        || (item && (item.class === 'monthImage' || item.class === 'pdf' || item.class === 'iconDivider'))
}

// Group order: Days of Remembrance, documents, PDFs, other icons, videos last.
function dateLinkGroup(item) {
    var icon = String(item && item.icon || '')
    var url = String(item && item.url || '')
    var type = String(item && item.type || '')
    if (icon === '-DOR' || icon.indexOf('divider.png') !== -1 || url.indexOf('days-remembrance') !== -1) {
        return [0, '']
    }
    if (icon === '-readingsDoc' || icon.indexOf('DOC.gif') !== -1 || /\.docx?(?:$|[?#])/i.test(url)) {
        return [1, '']
    }
    if (icon === '-pdf' || icon.indexOf('pdf.png') !== -1 || (item && item.class === 'pdf') || /\.pdf(?:$|[?#])/i.test(url)) {
        return [2, '']
    }
    if (icon === '-video' || icon.indexOf('video.svg') !== -1 || icon.indexOf('video.png') !== -1 || type === 'video' || isVideoUrl(url)) {
        return [4, '']
    }
    return [3, icon]
}

function sortDateLinks(links) {
    links.sort(function (a, b) {
        var ga = dateLinkGroup(a)
        var gb = dateLinkGroup(b)
        if (ga[0] !== gb[0]) return ga[0] - gb[0]
        if (ga[1] !== gb[1]) {
            return ga[1].localeCompare(gb[1], undefined, linkCompareOptions)
        }
        return dateLinkText(a).localeCompare(dateLinkText(b), undefined, linkCompareOptions)
    })
    return links
}

export default {
    name: 'listing', // for Vue debugger
    props: {
        onHome: Boolean
    },
    data () {
        return {
            title: "Dates",
            icon: '/statics/calendarWhite.png',
            includeHolyDays: storage.get('includeHolyDays', true),
            includeFeasts: storage.get('includeFeasts', true),
            includeOther: storage.get('includeOther', true),
            includeFast: storage.get('includeFast', false),
            suggestedStart: storage.get('suggestedStart', '1930'),
            originalYear: 0,
            firstYear: 9999,
            lastYear: -1,
            list: [],
            location: shared.coords.name,
            scrollDone: false,
            makeId: shared.makeId
        }
    },

    computed: {
        nextYear: function () {
            return this.lastYear + 1;
        },
        prevYear: function () {
            return this.firstYear - 1;
        },
        filteredList: function () {
            var filter = ['Today'];
            if (this.includeHolyDays) {
                filter.push('HS');
                filter.push('HO');
            }
            if (this.includeFeasts) {
                filter.push('M');
            }
            if (this.includeOther) {
                filter.push('Ayyam');
                filter.push('OtherDay');
            }
            if (this.includeFast) {
                filter.push('Fast');
            }
            return this.list.filter(item => filter.includes(item.Type));
        },
    },
    watch: {
        includeHolyDays: function (v) {
            storage.set('includeHolyDays', v)
        },
        includeFeasts: function (v) {
            storage.set('includeFeasts', v)
        },
        includeOther: function (v) {
            storage.set('includeOther', v)
        },
        includeFast: function (v) {
            storage.set('includeFast', v)
        },
        suggestedStart: {
            flush: 'sync',
            handler: function (v) {
                if (this._fromSuggestedStartBus) {
                    this._fromSuggestedStartBus = false
                    return
                }
                storage.set('suggestedStart', v)
                this.reloadDates()
                window._messageBus.$emit('suggestedStartChanged', v)
            }
        },
    },
    created: function () {
        var vue = this;

        window._messageBus.$on('setupDone', function () {
            vue.prepare();
        })
        // Subscribe even when the page is created before a location exists.
        // Otherwise the later pulse (changedDay) and a later move (locationChanged)
        // never refill a list that loadDates skipped.
        window._messageBus.$on('changedDay', function () {
            vue.prepare();
        })
        window._messageBus.$on('locationChanged', function () {
            vue.prepare();
        })
        // Dates and Today each keep their own Listing. The dropdown lives on
        // Dates, so Today has to hear the change or its upcoming times stay put.
        vue._onSuggestedStartChanged = function (v) {
            vue.applySuggestedStart(v)
        }
        window._messageBus.$on('suggestedStartChanged', vue._onSuggestedStartChanged)

        if (!badi.di || !badi.di.stamp) {
            vue.$router.push('/');
            return;
        }
        this.prepare();
    },
    mounted: function () {
        this.showToday();
    },
    beforeUnmount: function () {
        if (this._onSuggestedStartChanged) {
            window._messageBus.$off('suggestedStartChanged', this._onSuggestedStartChanged)
        }
    },
    methods: {
        applySuggestedStart: function (v) {
            var next = v == null ? storage.get('suggestedStart', '1930') : v
            // Dates already reloaded in the watcher. Reloading again on its
            // own broadcast would rebuild shared rows and collapse the links
            // Home just opened on the first upcoming date.
            if (this.suggestedStart === next) {
                return
            }
            this._fromSuggestedStartBus = true
            this.suggestedStart = next
            this.reloadDates()
        },
        reloadDates: function () {
            if (this.lastYear < this.firstYear) {
                this.prepare()
                return
            }
            this.list = []
            for (var i = this.firstYear; i <= this.lastYear; i++) {
                this.loadDates(i)
            }
        },
        // Name for the switch that shows a day's links, e.g. "Show 7 links for Naw-Rúz".
        linksLabel(day) {
            // The visible name: Feasts and Holy Days show A; the others show NameEn or NameAr.
            var raw = (day.Type === 'M' || (day.Type && day.Type[0] === 'H')) ? day.A : (day.NameEn || day.NameAr || day.A || '')
            var holder = document.createElement('div')
            holder.innerHTML = raw
            var name = (holder.textContent || '').replace(/\s+/g, ' ').trim()
            var n = day.links ? day.links.length : 0
            return messages.get(n === 1 ? 'a11yShowLink' : 'a11yShowLinks', { count: n, name: name })
        },
        showToday: function () {
            setTimeout(function () {
                var el = document.getElementsByClassName('item-content dayContent Today');
                if (el.length) {
                    el[0].scrollIntoView({ block: "center" });
                }
            }, 0)
        },
        prepare: function () {
            if (!window._nowDi || !badi.di || !badi.di.bYear) {
                return;
            }
            this.originalYear = badi.di.bYear;
            this.lastYear = -1;
            this.loadDates(this.originalYear);

            if (badi.di.bMonth > 17 || badi.di.bMonth === 0) {
                this.loadDates(this.nextYear);
            }
        },
        ayyam2: function (day) {
            // console.log(day)
            return day.lastDayDi.gCombinedY
        },
        resetToFirstYear: function () {
            var vue = this;
            vue.list = [];
            this.firstYear = this.originalYear;
            this.lastYear = this.originalYear;
            vue.loadDates(this.originalYear);
        },
        getDateLinks: function (day) {
            if (day.links) {
                // console.log('reused links')
                return day.links;
            }
            // Look up this day only. datelinks.json also holds Count-page song
            // lists under verse ids (allah-u-abha-95 and the others). Those
            // ids are not day ids, and nothing here walks every key.
            var id = shared.makeId(day);
            var info = dateLinksInfo[id];
            var links = [];
            if (info) {
                this.getLinks(links, info);
            }

            var parts = id.split('-');
            info = dateLinksInfo[parts[0]];
            if (info) {
                this.getLinks(links, info);
            }

            if (parts[0] === 'M') {
                var id2 = parts[0] + parts[2];
                info = dateLinksInfo[id2];
                if (info) {
                    this.getLinks(links, info);
                }
            } else { }
            sortDateLinks(links);
            day.links = links;
            return day.links;
        },
        getLinks: function (links, info) {
            for (var i = 0; i < info.length; i++) {
                var item = info[i];
                switch (item.icon) {
                    case '-badiMonthA':
                        item.icon = '/images/thumb/' + item.url + '.jpg';
                        item.url = '/images/' + item.url;
                        item.class = 'monthImage'
                        break;
                    case '-DOR':
                        item.icon = '/statics/divider.png';
                        item.class = 'iconDivider'
                        item.width = 44
                        item.height = 26
                        break;
                    case '-pdf':
                        item.icon = '/statics/pdf.png';
                        item.class = 'pdf'
                        item.width = 48
                        item.height = 48
                        break;
                    case '-readingsDoc':
                        item.icon = '/statics/DOC.gif';
                        item.class = 'icon20'
                        item.width = 20
                        item.height = 20
                        break;
                    case '-readingsWeb':
                        item.icon = '/statics/web.png';
                        item.class = 'icon20'
                        item.width = 20
                        item.height = 20
                        break;
                    case '-video':
                        item.icon = '/statics/video.svg';
                        item.class = 'icon20'
                        item.width = 20
                        item.height = 20
                        break;
                    default:
                        if (typeof item.icon === 'string' && item.icon.charAt(0) === '-') {
                            item.icon = '/statics/web.png';
                            item.class = 'icon20'
                            item.width = 20
                            item.height = 20
                        }
                        break;
                }
                if (isVideoUrl(item.url) && !keptLinkIcon(item)) {
                    item.icon = '/statics/video.svg'
                    item.class = 'icon20'
                    item.width = 20
                    item.height = 20
                }
                links.push(item);
            }
        },
        getSpecialTime: function (day) {
            var prefix = 'Suggested start at';
            var list = ['SpecialTime'];

            switch (day.EventType) {
                case 'Tablet':
                    prefix = 'Recite tablet at';
                    list.push('setTime')
                    break;

                case 'Celebrate':
                    prefix = 'Celebrate at';
                    list.push('setTime')
                    break;

                default:
                    if (!this.suggestedStart || !day.EventTime) {
                        return {
                            classes: '',
                            html: ''
                        }
                    }
                    break;
            }

            return {
                // must be a better way to bind to two values...
                classes: list,
                html: prefix + ' ' + day.EventTime
            }
        },
        getNoWork: function (v) {
            if (v) {
                return 'Suspend work on ' + v
            }
        },
        getNoWorkClass: function (weekday) {
            var list = ['NoWork'];
            if (weekday > 0 && weekday < 6) {
                // very simple M - F. Should be settable by user!
                list.push('Workday')
            }
            return list;
        },
        loadDates: function (year) {
            var vue = this;
            // debugger;
            // console.log('load dates', year)
            if (!window._nowDi) {
                console.log('skip', year, ' not ready')
                return;
            }
            if (year < vue.firstYear) {
                vue.firstYear = year
            }
            if (year > vue.lastYear) {
                vue.lastYear = year
            }
            if (year === vue.originalYear) {
                vue.list.splice(0);
            }
            // console.log('loading', year)
            var info = badi.buildSpecialDaysTable(year, this.suggestedStart);

            window._days = cloneDeep(info); // for use in Grid and for developer access in console
            vue.list = vue.list.concat(info.map(function (d) {
                return extendDayInfo(vue, d, year - vue.originalYear)
            }));
            vue.list.sort(sortDates)

            if (vue.onHome) {
                // vue.includeFeast = true;
                // vue.includeFast = true;
                // vue.includeHolyDays = true;
                // vue.includeOther = true;
                var numShown = 0;
                var toShow = 4;
                var today = window._nowDi.frag1SunTimes.sunset;
                var newList = vue.list.filter(function (day) {
                    if (numShown >= toShow) {
                        return false;
                    }
                    if (day.di.frag1SunTimes.sunset < today) {
                        return false;
                    }
                    if (day.Type === 'Today') {
                        return false;
                    }
                    if (numShown === 0) {
                        day.showingLinks = true;
                    }
                    numShown++;
                    return true;
                });
                vue.list = newList;
            }

            // if (!this.scrollDone) {
            //   this.moveToThisMonth()
            //   this.scrollDone = true;
            // }
        },
        moveToThisMonth: function () {
            var target = shared.makeId({
                Type: 'M',
                di: badi.di
            });
            setTimeout(function () {
                var el = document.getElementById(target);
                if (el) {
                    el.scrollIntoView(true);
                }
            }, 0)
        },
        test: function (cell) {
            switch (cell.data) {
                case 'M':
                    return "Feast"
                case 'HS':
                case 'HD':
                    return "Holy Day"
                default:
                    return cell;
            }
        }
    }
}

function extendDayInfo (vue, d, diff) {
    d.showingLinks = false;
    d.Month = '{bMonthNamePri} {bYear}'.filledWith(d.di)
    if (Math.abs(diff) % 2 === 1) {
        d.RowClass.push('oddYear')
    }
    d.links = vue.getDateLinks(d)
    return d;
}

function sortDates (a, b) {
    return a.GDate < b.GDate ? -1 :
        a.GDate > b.GDate ? 1 :
            a.Type === 'Fast' ? 1 :
                a.Type === 'M' ? -1 :
                    a.Type === 'HS' ? -1 :
                        a.Type === 'HO' ? -1 :
                            1;
}
