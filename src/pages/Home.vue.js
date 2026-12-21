import messages from '../scripts/messages'
import { tapAnnouncement } from '../scripts/announce'
import { brandColor, chartColors, themeChosen, setThemeChosen } from '../scripts/palette'
import ThemeChooser from '../components/ThemeChooser.vue'
import badiCalc from '../scripts/badiCalc'
import sunCalc from '../scripts/sunCalc'
import storage from '../scripts/storage'
import Grid19 from '../components/Grid19.vue'
import Verse from './Verse.vue'
import Listing from './Listing.vue'
import prayerHelper from '../scripts/prayerLinkHelper'
import dateLinksInfo from '../assets/datelinks.json'
import * as notificationHelper from '../scripts/notificationHelper'
import { isIosBrowserTab } from '../scripts/platform'


import * as shared from '../scripts/shared'
import '../scripts/stringExt'
import moment from 'moment-timezone'
import routeList from './routes'
import { ensureSession, rememberCounter, LEGACY_VERSE_ID } from '../scripts/counterVerses'

export default {
    data() {
        return {
            name: 'Home',
            title: messages.get('HomePage', null, 'Today'),
            icon: '/statics/sunWhite.png',
            location: shared.coords.name,
            // A crawler default is already applied before this component is
            // created, so the first render is Today rather than setup.
            setupDone: shared.ephemeralCoordsActive(),
            notificationStatus: shared.notifications.wanted,
            toggleVerseSpeech: false,
            tapNum: storage.get('tapNum', 0),
            tapGroup95: storage.get('tapGroup95', 1),
            tapContinue: storage.get('tapContinue', false),
            tapBtnDisabled: false,
            tapBtnText: '',
            tapAnnouncement: '',
            tapLastTime: 0,
            tapAutoRunning: false,
            tapAutoTimer: null,
            tapChimeAfter: false, // dev only - after or instead of regular sound?
            tapAutoDelay: storage.get('tapAutoDelay', 2000),
            tapAuto: storage.get('tapAuto', true),
            tapSounds: storage.get('tapSounds', true),
            prayer: prayerHelper.getRandom(),
            addToHomeScreenEvent: null,
            iosInstallHint: isIosBrowserTab(),
            iosInstallOpen: false,
            themeChosen: themeChosen()
        }
    },
    components: {
        ThemeChooser,
        Grid19,
        Listing,
        Verse
    },
    computed: {
        tapLabel() {
            var values = { action: String(this.tapBtnText || '').replace(/<[^>]+>/g, ''), count: this.tapNum, total: 95, round: this.tapGroup95 };
            return messages.get(this.tapContinue && this.tapGroup95 > 1 ? 'a11yTapLabelRound' : 'a11yTapLabel', values);
        },
        autoSecondsText() {
            var seconds = (Math.round(this.tapAutoDelay / 100) / 10).toFixed(1);
            return messages.get(seconds === '1.0' ? 'a11ySecond' : 'a11ySeconds', { seconds: seconds });
        },
        verseTime() {
            return (this.di.bNow ? (this.di.bNow.eve ? 'Evening' : 'Daytime') : 'A') + " <u>V</u>erse from Bahá'u'lláh";
        },
        position() {
            return null;
        },
        tapSoundForSteps() {
            return document.getElementById('tapSoundForSteps');
        },
        tapSoundForSteps19() {
            return document.getElementById('tapSoundForSteps19');
        },
        tapSoundForEnd() {
            return document.getElementById('tapSoundForEnd');
        },
        di() {
            // pulseNum ticks every minute. Vue 2 re-rendered whenever this
            // computed ran; Vue 3 skips the update when the returned object is
            // the same reference. badiCalc.di is mutated in place, so a shallow
            // copy is what lets Today, the verse heading, and the Day / Month /
            // Year / Unity strips follow sunset, midnight, and resume.
            var dummy = this.$store.state.pulseNum;
            var src = badiCalc.di;
            if (!src) return src;
            var copy = Object.assign({}, src);
            copy._pulse = dummy;
            return copy;
        },
        timeFormat() {
            return storage.get('use24hour', false) ? 'HH:mm' : 'h:mm a';
        },
        // dayDisplay() {
        //   /*
        //   <div class="card">
        //         <div class="card-content" v-html="dayDisplay"></div>
        //       </div>
        //   */

        //   var html = this.fillDayDisplay(this.di);
        //   return html;
        // },
        sunDisplay() {
            //var now = moment(di.currentTime);
            // var info = [
            //   di.bNow.eve ? 'Eve' : 'Day',
            //   now.format('H:mm')
            // ];
            // if (now.hour() > 11) {
            //   info.push(now.format('h:mma'))
            // }
            // return info.join(' – ');

            // return 'Today in '
            //   + this.location
            //   + '<span> – ' + now.format(this.timeFormat)

            // + ' – {bWeekdayNamePri} ({bWeekdayNameSec})'.filledWith(di)
            // + '</span>';
            return 'Time in'; // in <strong>' + this.location + '</strong>';
        },
        pageList() {
            return routeList.menuPages.filter(function(p) {
                return p.to !== '/'
            });
        },
        shortDay() {
            return shared.formats.shortDay.filledWith(this.di)
        },
        thisMonthImage() {
            //sample: M-174-09
            var id = 'M-{bYear}-{bMonth00}'.filledWith(this.di);
            var info = dateLinksInfo[id];
            if (!info) {
                return '';
            }
            var link = info[0].url;
            var url = link[0] === '/' ? link : '/images/' + link;
            return url;
        }
    },

    beforeMount() {
        // console.log('before mount', routeList)
        // this.pages = routeList.default.named;
        // this.pageList = routeList.default.menuPages;
    },
    mounted() {
        var vue = this;

        window._messageBus.$on('setupDone', function() {
            vue.afterSetupDone();
        });

        window.addEventListener('beforeinstallprompt', (event) => {
            // Prevent Chrome <= 67 from automatically showing the prompt
            event.preventDefault();
            // Stash the event so it can be triggered later.
            vue.addToHomeScreenEvent = event;
        });

        if (shared.coords.sourceIsSet) {
            // console.log('emit setupDone 2')
            window._messageBus.$emit('setupDone');
        }

        if (!shared.coords.tz) {
            shared.coords.tz = new Date().getTimezoneOffset();
        }

        // (adsbygoogle = window.adsbygoogle || []).push({});

        window.addEventListener('resize', this.handleResize)
        window.addEventListener('keyup', this.keyup)
        // Light/dark or palette change: redraw the sun chart in the new colours.
        window.addEventListener('themechange', this.handleResize)
        this._onThemeChosen = function() { vue.themeChosen = themeChosen(); };
        window.addEventListener('themechosen', this._onThemeChosen)

        this._onLegacyCounter = this.onLegacyCounter.bind(this);
        window._messageBus.$on('counterVerses', this._onLegacyCounter);

        this.makeTapDots();
        this.updateTapDisplay();
        this.syncTapDots();
        this.tapSoundForSteps.addEventListener("ended", function() {
            // console.log('sounded', vue.tapNum, vue.tapSounds)
            if (vue.tapChimeAfter) {
                if (vue.tapNum === 95) {
                    // console.log('play 95');
                    vue.playSound(vue.tapSoundForEnd);
                } else if (vue.tapNum % 19 === 0) {
                    // console.log('play', 19, vue.tapNum);
                    vue.playSound(vue.tapSoundForSteps19);
                }
            }
        });

        document.addEventListener('pulsed', vue.onPulse, false)

        window._messageBus.$on('notificationPermissionChanged', function() {
            vue.notificationStatus = shared.notifications.wanted;
        });

        window._messageBus.$on('locationChanged', function() {
            vue.$store.state.pulseNum++;

            prepareSunDisplay(vue.di, vue.timeFormat);

            vue.location = shared.coords.name
                // console.log(shared.coords.source)
                // if (!vue.setupDone) {
                //     if (shared.coords.sourceIsSet) {
                //         console.log('emit setupDone 1')
                //         _messageBus.$emit('setupDone');
                //     }
                // }
        });
    },
    activated() {
        var vue = this;
        // The crawler place is Asia/Jerusalem on purpose. Its offset will not
        // match a bot running in another zone, and that must not reopen setup.
        if (!shared.ephemeralCoordsActive() && shared.coords.tz && shared.coords.tz !== new Date().getTimezoneOffset()) {
            shared.coords.source = 'tz?';
            vue.setupDone = false;
        }
        drawChart(local.sun, this.timeFormat, true)
    },
    deactivated() {
        this.tapAutoRunning = false;
        clearTimeout(this.tapAutoTimer);
    },
    // doWorkOnPulse() {
    //   console.log('pulse in home');
    //   drawChart(local.sun)
    // },
    // updated() {
    // console.log('mounted', routeList)
    // this.$nextTick(() => {
    // })
    // this.pulseNumber = pulse.pulseNumber
    // fillDayDisplay(this)
    // prepareSunDisplay(this)
    //   drawChart(local.sun)
    // },
    beforeUpdate() {
        // console.log('update', routeList)
    },
    beforeUnmount() {
        window.removeEventListener('resize', this.handleResize)
        window.removeEventListener('themechange', this.handleResize)
        if (this._onThemeChosen) window.removeEventListener('themechosen', this._onThemeChosen)
        if (this._onLegacyCounter) window._messageBus.$off('counterVerses', this._onLegacyCounter)
    },
    watch: {
        tapContinue: function(a) {
            console.log('continue', a)
            if (a) {
                this.tapBtnDisabled = false;
            } else {
                this.tapGroup95 = 1;
                storage.set('tapGroup95', this.tapGroup95);
                this.mirrorLegacy();
            }
            storage.set('tapContinue', a);
            this.syncTapDots();
            this.updateTapDisplay();
        },
        tapSounds: function(a) {
            storage.set('tapSounds', a);
        },
        tapAutoRunning: function(a) {
            this.updateTapDisplay();
            if (!a) {
                clearTimeout(this.tapAutoTimer);
            }
        },
        tapAuto: function(a) {
            storage.set('tapAuto', a);
            this.tapAuto = a;
            if (!a) {
                clearTimeout(this.tapAutoTimer);
                this.tapAutoRunning = false;
            }
            this.updateTapDisplay();
        },
        tapAutoDelay: function(a, b) {
            if (isNaN(a)) {
                // not sure why, but sometimes get isNaN
                // reset it from last known good value
                console.log('bad delay', a, b)
                this.tapAutoDelay = storage.get('tapAutoDelay', 2000);
                return;
            }
            storage.set('tapAutoDelay', a);
            clearTimeout(this.tapAutoTimer);
            if (this.tapAutoRunning) {
                // determine time since last tap
                var elapsed = new Date().getTime() - this.tapLastTime;
                var timeTillNext = Math.max(0, this.tapAutoDelay - elapsed);
                // console.log('new delay', elapsed, timeTillNext, this.tapAutoDelay);

                this.tapAutoTimer = setTimeout(this.doTap, timeTillNext);
            }
        },
        // di: function() {
        //     console.log('di changed')
        //     this.drawChart();
        //     // fillDayDisplay(this)
        //     // prepareSunDisplay(this)
        // }
    },
    methods: {
        addToHomeScreen() {
            var vue = this;
            console.log('show add to home')
            var deferredPrompt = vue.addToHomeScreenEvent;
            if (deferredPrompt) {
                console.log('show add to home prompt')
                deferredPrompt.prompt();
                // Wait for the user to respond to the prompt
                deferredPrompt.userChoice
                    .then((choiceResult) => {
                        if (choiceResult.outcome === 'accepted') {
                            console.log('User accepted the A2HS prompt');
                        } else {
                            console.log('User dismissed the A2HS prompt');
                        }
                        vue.addToHomeScreenEvent = null;
                    });
            }
        },
        onPulse: function() {
            var vue = this;
            // di is a computed snapshot. Assigning to it is ignored in Vue 3
            // and used to leave the Day strip on the previous date.
            prepareSunDisplay(vue.di, vue.timeFormat);
            this.drawChart();
        },
        info: function(mode) {
            var di = this.di;
            var type, type2, desc, num, month;
            var mid = '';
            var ayyamiha = false;
            switch (mode) {
                // case 'week':
                //   type = '…in this Week';
                //   desc = 'Day – <b>{bWeekday}</b> – {bWeekdayNamePri} ({bWeekdayNameSec})'.filledWith(di);
                //   num = di.bWeekday;
                //   break;
                case 'month':
                    if (di.bMonth) {
                        desc = 'Day {bDay}'.filledWith(di);
                        mid = '<b>{bDayNamePri}</b> ({bDayNameSec})'.filledWith(di);
                        type = '…in this Month';
                    } else {
                        // ayyam-i-ha
                        type = '…in the <b>{bMonthNamePri}</b> ({bMonthNameSec})'.filledWith(di);
                        ayyamiha = di.numDaysInAyyamiHa;
                        desc = 'Day <b>{bDay}</b>'.filledWith(di);
                    }
                    num = di.bDay;
                    month = di.bMonth;
                    break;
                case 'year':
                    type = '…in this Year';
                    num = di.bMonth;
                    if (num) {
                        desc = 'Month {bMonth}'.filledWith(di);
                        mid = '<b>{bMonthNamePri}</b> ({bMonthNameSec})'.filledWith(di);
                    } else {
                        desc = '<b>{bMonthNamePri}</b> ({bMonthNameSec})'.filledWith(di);
                        num = 0;
                    }
                    break;
                case 'vahid':
                    type = '…in this ' + di.VahidLabelPri;
                    type2 = di.VahidLabelSec;
                    desc = 'Year {bYearInVahid} ({bYear} BE)'.filledWith(di)
                    mid = '{bYearInVahidNamePri} ({bYearInVahidNameSec})'.filledWith(di)
                    num = di.bYearInVahid;
                    break;
                case 'kull':
                    type = '…in this ' + di.KullishayLabelPri;
                    type2 = di.KullishayLabelSec;
                    num = di.bVahid;
                    // desc = '{VahidLabelPri} ({VahidLabelSec}) – {bVahid}'.filledWith(di)
                    desc = '{VahidLabelPri} {bVahid}'.filledWith(di)
                    break;
                    // case 'kull2':
                    //   type = '??';
                    //   desc = '{bKullishay} ({KullishayLabelSec})'.filledWith(di);
                    //   num = 1;
                    //   break;
            }
            return {
                num: num,
                mode: mode,
                desc: desc,
                mid: mid,
                elementNum: di.elementNum,
                type: type,
                type2: type2,
                ayyamiha: ayyamiha,
                month: month
            };
        },
        confirmTheme: function() {
            setThemeChosen();
            this.themeChosen = true;
        },
        handleResize: function(event) {
            var vue = this;
            setTimeout(function() {
                drawChart(local.sun, vue.timeFormat, true)
            }, 0);
        },
        refresh: function() {
            window.doPulse();
            notificationHelper.showNow();
        },
        showPrayerOnline: function(link) {
            // read 'prayers.json'; json created with:
            // JSON.stringify($('.prayerlinks tr:not(.headingrow)').map(function(i,el){ var tr=$(el); var a = tr.find('a'); return { link: 'http://www.bahaiprayers.org/' + a.attr('href'), text: a.text(), by: tr.find('.cauthor').text() }}).get())
            window.open(link, '_blank');
        },
        getNewPrayer: function() {
            this.prayer = prayerHelper.getRandom()
        },
        // fillDayDisplay: function (di) {
        //   var answers = [];
        //   // var di = badiCalc.di;

        //   answers.push({
        //     t: 'Day of Month',
        //     v: '{bDayNamePri} – {bDayNameSec} – <b>{bDay}</b>'.filledWith(di)
        //   });
        //   answers.push({
        //     t: 'Day of Week',
        //     v: '{bWeekdayNamePri} – {bWeekdayNameSec} – {bWeekday}'.filledWith(di)
        //   });
        //   answers.push({
        //     t: 'Month',
        //     v: '<b>{bMonthNamePri}</b> – {bMonthNameSec} – {bMonth}'.filledWith(di)
        //   });
        //   answers.push({
        //     t: 'Section of Year',
        //     v: '{element}'.filledWith(di)
        //   });
        //   answers.push({
        //     t: 'Year',
        //     v: 'Year {bYearInVahid} of Vahid {bVahid} – <b>{bYear}</b>'.filledWith(di)
        //   });

        //   return answers.map(function (ans) {
        //     return `<div class="line ${ans.c || ''}"><label>${ans.t}</label> <span>${ans.v}</span></div>`;
        //   }).join('');

        // },
        updateTapDisplay: function() {
            if (this.tapAuto) {
                this.tapBtnText = this.tapAutoRunning ? 'Pau<u>s</u>e' : this.tapNum === 0 ? '<u>S</u>tart' : 'Re<u>s</u>ume';
            } else {
                this.tapBtnText = '<u>T</u>ap';
            }
        },
        tap95: function() {
            this.initializeSounds();
            if (this.tapAuto) {
                clearTimeout(this.tapAutoTimer);
                if (this.tapAutoRunning) {
                    this.tapAutoRunning = false;
                } else {
                    this.tapAutoTimer = setTimeout(this.doTap, 200);
                    this.tapAutoRunning = true;
                }
                this.updateTapDisplay();
            } else {
                this.doTap();
            }
        },
        initializeSounds: function() {
            // only do once
            // if (!this.tapNum && this.tapSounds) {
            // this.playSound(this.tapSoundForSteps19, .1);
            // this.playSound(this.tapSoundForEnd, .1);
            // this.playSound(this.tapSoundForSteps, .1);
            // }
        },
        syncTapDots: function() {
            // call to update dots if may be out of sync
            // console.log('sync dots')
            var dot;
            for (var i = 1; i <= 95; i++) {
                dot = document.getElementById('tap_' + i);
                if (i <= this.tapNum) {
                    dot.classList.add('tapped');
                } else {
                    dot.classList.remove('tapped');
                }
            }

            this.makeGroupDots();
        },
        doTap: function() {
            clearTimeout(this.tapAutoTimer);
            if (this.tapNum === 95 && !this.tapContinue) {
                this.tapAutoRunning = false;
                this.tapBtnDisabled = true;

                // don't change visible, but set the storage so that they are
                // reset on next load.
                storage.set('tapNum', 0);
                storage.set('tapGroup95', 1);
                this.mirrorLegacy({ storedCount: 0, storedGroup: 1, locked: true });
                this.updateTapDisplay();
                return;
            }

            this.tapNum++;

            if (this.tapNum > 95) {
                this.tapNum = 1;
                this.tapGroup95++;
                this.syncTapDots();
            }

            storage.set('tapNum', this.tapNum);
            storage.set('tapGroup95', this.tapGroup95);
            this.mirrorLegacy({ locked: false });

            document.getElementById('tap_' + this.tapNum).classList.add('tapped');
            this.makeGroupDots();
            if (this.tapSounds) {
                // if (this.tapNum === 95) {
                //   this.playSound(this.tapSoundForEnd);
                // } else if (this.tapNum % 19 === 0) {
                //   this.playSound(this.tapSoundForSteps19);
                // } else {
                // }
                if (this.tapChimeAfter) {
                    this.playSound(this.tapSoundForSteps);
                } else {
                    if (this.tapNum === 95) {
                        this.playSound(this.tapSoundForEnd);
                    } else if (this.tapNum % 19 === 0) {
                        this.playSound(this.tapSoundForSteps19);
                    } else {
                        this.playSound(this.tapSoundForSteps);
                    }
                }
            }
            if (this.tapNum === 95 && !this.tapContinue) {
                this.tapAutoRunning = false;
            }
            this.announceTap();
            if (this.tapAutoRunning) {
                this.tapAutoTimer = setTimeout(this.doTap, this.tapAutoDelay);
            }
            this.tapLastTime = new Date().getTime();
        },
        // What is said depends on the Counter announcements setting (Other Settings).
        announceTap: function() {
            var text = tapAnnouncement(messages, this.tapNum, 95, this.tapGroup95,
                this.tapContinue ? 'a11yRoundDone' : 'a11yCountDone');
            if (!text) return;
            var vue = this;
            vue.tapAnnouncement = '';
            vue.$nextTick(function() {
                vue.tapAnnouncement = text;
            });
        },
        playSound: function(s, volume) {
            // console.log('play sound', s)
            try {
                s.currentTime = 0;
                s.pause();
                s.currentTime = 0;
            } catch (e) {
                console.log('catch 1', e)
            }
            try {
                s.volume = volume || 1;
                s.play().catch(function(e) {
                    console.log('catch 2', e)
                });
            } catch (e) {
                console.log('catch 3', e)
            }
        },
        reset95: function() {
            this.tapNum = 0; // testing
            this.tapGroup95 = 1;

            storage.set('tapNum', this.tapNum);
            storage.set('tapGroup95', this.tapGroup95);
            this.mirrorLegacy({ locked: false });

            this.tapAutoRunning = false;
            this.tapBtnDisabled = false;
            clearTimeout(this.tapAutoTimer);
            this.syncTapDots();
            this.updateTapDisplay();
        },
        makeTapDots: function() {
            var html = [];
            var perRow = 19;
            for (var r = 0; r < 5; r++) {
                html.push('<div>');
                for (var c = 0; c < perRow; c++) {
                    var num = (1 + r * perRow + c);
                    if (num > 95) {
                        // if not 19 per row
                        break;
                    }
                    var classes = num % 5 === 0 ? ' class=five' : '';
                    html.push('<span id=tap_' + num + classes + '></span>')
                }
                html.push('</div>');
            }
            var host = document.getElementById('tapDots');
            host.innerHTML = html.join('');
        },
        makeGroupDots: function() {
            var host = document.getElementById('groupDots');
            if (!this.tapContinue) {
                host.innerHTML = '';
                return;
            }

            var html = [];
            var maxDots = 9; // max for this tool
            var currentGroup = this.tapGroup95;
            // only show one more than we need
            html.push('<div>');
            for (var num = 1; num <= maxDots; num++) {
                var classes, text, pct, style;
                if (num < currentGroup) {
                    classes = ' class=tapped';
                    text = '95';
                    pct = 100;
                    style = 'background: linear-gradient(to top, #FFA726 {0}%, var(--dot-empty, #eee) {0}%);'.filledWith(pct);
                } else if (num === currentGroup) {
                    classes = '';
                    text = this.tapNum;
                    pct = (1 + this.tapNum * 0.95);
                    style = 'background: linear-gradient(to top, #FFA726 {0}%, var(--dot-empty, #eee) {0}%);'.filledWith(pct);
                } else {
                    classes = ' class=future';
                    text = '&nbsp;';
                    style = '';
                }
                html.push('<span{0} style="{2}">{1}</span>'.filledWith(classes, text, style));

                // for (i = 1; i <= this.tapGroup95 + 1; i++) {
                //     dot = document.getElementById('group_' + i);
                //     if (dot) {
                //         if (i <= this.tapGroup95) {
                //             dot.classList.add('tapped');
                //             dot.innerText = '95';
                //         } else {
                //             dot.classList.remove('tapped');
                //             dot.innerText = this.tapNum;
                //         }
                //     } else {
                //         console.log('group dot?', i, this.tapGroup95 + 1)
                //     }
                // }
            }
            html.push('</div>');
            host.innerHTML = html.join('');
        },
        drawChart: function() {
            drawChart(local.sun, this.timeFormat);
        },
        mirrorLegacy: function(options) {
            options = Object.assign({}, options);
            var live = ensureSession();
            var locked = options.locked != null ? options.locked : !!live.locked[LEGACY_VERSE_ID];
            if (locked && options.storedCount == null) options.storedCount = 0;
            if (locked) options.locked = true;
            rememberCounter(LEGACY_VERSE_ID, this.tapNum, this.tapGroup95, options);
        },
        onLegacyCounter: function(id) {
            if (id !== LEGACY_VERSE_ID) return;
            var live = ensureSession();
            var entry = live.counts[LEGACY_VERSE_ID];
            if (!entry) return;
            var locked = !!live.locked[LEGACY_VERSE_ID];
            this.tapNum = entry.count;
            this.tapGroup95 = entry.group;
            if (locked) {
                this.tapAutoRunning = false;
                clearTimeout(this.tapAutoTimer);
                this.tapBtnDisabled = true;
            } else {
                this.tapBtnDisabled = false;
            }
            if (document.getElementById('tap_1')) this.syncTapDots();
            this.updateTapDisplay();
        },
        keyup: function(ev) {
            if (this.$route.name !== 'Home') return;
            // Single-letter shortcuts: not with a modifier key, and not while
            // typing in a field or using a control that takes letters.
            if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.repeat) return;
            var target = ev.target;
            if (target && target.closest && target.closest('input, select, textarea, [contenteditable], [role="slider"], .q-popover')) return;
            switch (ev.code) {
                case 'KeyV':
                    this.toggleVerseSpeech = !this.toggleVerseSpeech;
                    break;

                case 'KeyT':
                    if (!this.tapAuto) {
                        this.tap95(); // do the tap
                    }
                    break;

                case 'KeyS':
                    if (this.tapAuto) {
                        this.tap95(); // start/stop
                    }
                    break;
            }
        },
        changeLocation() {
            shared.coords.source = '?';
            this.setupDone = false;
        },
        afterSetupDone() {
            var vue = this;

            vue.setupDone = true;

            vue.$store.state.pulseNum++;

            prepareSunDisplay(vue.di, vue.timeFormat);
            setTimeout(function() {
                drawChart(local.sun, vue.timeFormat, true);
            }, 10);
        }
    }
}

var local = {
    sun: null,
    chart: null
};

function prepareSunDisplay(di, timeFormat) {
    var answers = [];

    const readableFormat = 'ddd, MMM D [at] ' + timeFormat;
    const nowFormat = readableFormat; // 'ddd, MMM D [at] HH:mm:ss';

    const now = moment(di.currentTime);
    const noon = moment(now).hour(12).minute(0).second(0);
    const tomorrowNoon = moment(noon).add(24, 'hours');

    const sun1 = sunCalc.getTimes(noon);
    const sunrise1 = moment(sun1.sunrise);
    const sunset1 = moment(sun1.sunset);

    var sun = {
        setStart: null,
        nadir: null,
        rise: null,
        noon: null,
        setEnd: null,
        now: now,
        diStamp: di.stamp
    };

    if (now.isAfter(sunset1)) {
        // eve of day1 into day2
        // answers.push({
        //   t: `Starting Sunset:`,
        //   v: sunset1.format(readableFormat)
        // });

        var sun2 = sunCalc.getTimes(tomorrowNoon);
        var sunrise2 = moment(sun2.sunrise);
        var sunset2 = moment(sun2.sunset);

        sun.setStart = sunset1;
        sun.rise = sunrise2;
        sun.noon = moment(sun2.solarNoon);
        sun.nadir = moment(sun2.nadir);
        sun.setEnd = sunset2;

        // if (now.isBefore(sunrise2)) {
        //   answers.push({
        //     t: `Now:`,
        //     v: now.format(nowFormat),
        //     c: 'now'
        //   });
        //   answers.push({
        //     t: `Sunrise:`,
        //     v: sunrise2.format(readableFormat)
        //   });
        // } else {
        //   answers.push({
        //     t: `Sunrise:`,
        //     v: sunrise2.format(readableFormat)
        //   });
        //   answers.push({
        //     t: `Now:`,
        //     v: now.format(nowFormat),
        //     c: 'now'
        //   });
        // }
        // answers.push({
        //   t: `Ending Sunset:`,
        //   v: sunset2.format(readableFormat)
        // });

        setNextRefreshAt(sunset2);
    } else {
        // get prior sunset
        var sun0 = sunCalc.getTimes(moment(noon).subtract(24, 'hours'));
        var sunset0 = moment(sun0.sunset);

        sun.setStart = sunset0;
        sun.rise = sunrise1;
        sun.noon = moment(sun1.solarNoon)
        sun.nadir = moment(sun1.nadir)
        sun.setEnd = sunset1;

        // answers.push({
        //   t: `Starting Sunset:`,
        //   v: sunset0.format(readableFormat)
        // });
        // if (now.isBefore(sunrise1)) {
        //   answers.push({
        //     t: `Now:`,
        //     v: now.format(nowFormat),
        //     c: 'now'
        //   });
        //   answers.push({
        //     t: `Sunrise:`,
        //     v: sunrise1.format(readableFormat)
        //   });
        // } else {
        //   answers.push({
        //     t: `Sunrise:`,
        //     v: sunrise1.format(readableFormat)
        //   });
        //   answers.push({
        //     t: `Now:`,
        //     v: now.format(nowFormat),
        //     c: 'now'
        //   });
        // }
        // answers.push({
        //   t: `Ending Sunset:`,
        //   v: sunset1.format(readableFormat)
        // });

        setNextRefreshAt(sunset1);
    }

    local.sun = sun;

    return '';
    //   return answers.map(function (ans) {
    //     return `<div class="line ${ans.c || ''}"><label>${ans.t}</label> <span>${ans.v}</span></div>`;
    //   }).join('');
}

function setNextRefreshAt(refreshTime, midnightUpdate) {
    // if (!midnightUpdate && moment().date() !== refreshTime.date()) {
    //   // update at midnight before the next sunset
    //   var midnight = moment(refreshTime).set('hour', 0);
    //   midnight.set('minute', 0);
    //   midnight.set('second', 1);

    //   setNextRefreshAt(midnight, true);
    //   setNextRefreshAt(refreshTime, true);
    //   return;
    // }

    // console.log('setting refresh for ' + refreshTime.toString());

    // setFocusTime(refreshTime.toDate());
    // refreshDateInfo();

    // var options = {
    //   id: 0,
    //   title: '{bDay} {bMonthNamePri} {bYear}'.filledWith(_di),
    //   text: '{nearestSunset}'.filledWith(_di),
    //   at: refreshTime.toDate(),
    //   icon: 'res://ic_stat_18.png', //?? not working
    //   ongoing: true
    // };

    // if (midnightUpdate) {
    //   options.sound = null;
    // }

    // cordova.plugins.notification.local.schedule(options);

    //  chrome.alarms.create('refresh', { when: m.valueOf() });
    //    var ms = m.diff(moment());
    //    log('timeout in ' + ms);
    //    clearTimeout(settings.refreshTimeout);
    //    settings.refreshTimeout = setTimeout(function () {
    //      refreshDateInfo();
    //      doNotification();
    //      show(); // will set next timeout
    //    }, ms);
}


var _chart = null;
var _lastChartDay = null;
var _fontSize = '11px';
var _fontColor = '#666'; // set from chartColors() on each draw
var highchartsLib = null;
var highchartsLoading = null;

function drawChart(sun, timeFormat, redraw) {
    //   setStart: null,
    //   rise: null,
    //   setEnd: null,
    //   now: now
    if (!document.getElementById('sunChart')) {
        // console.log('sunChart does not exist')
        return;
    }
    // The sun chart is not on the first-time location screen. Load Highcharts
    // only once that element is on the page.
    if (!highchartsLib) {
        if (!highchartsLoading) {
            highchartsLoading = import('highcharts').then(function (mod) {
                highchartsLib = mod.default || mod;
            });
        }
        highchartsLoading.then(function () {
            drawChart(sun, timeFormat, redraw);
        });
        return;
    }
    var Highcharts = highchartsLib;

    var key = sun.diStamp;
    if (_lastChartDay === key && !redraw) {
        showNowLine(_chart, sun, timeFormat);
        return;
    } else {
        _lastChartDay = key;
    }
    // console.log('drawing chart')


    // var weekDayInfo = '<span class="wk1">Weekday – <b>{bWeekday}</b> – {bWeekdayNamePri} ({bWeekdayNameSec})</span> &nbsp; <span class="wk2">…in this Week</span>'.filledWith(_nowDi);
    var weekDayInfo = 'Weekday {bWeekday}<br>{bWeekdayNamePri} ({bWeekdayNameSec})'.filledWith(_nowDi);

    var yFactor = 5;
    var twilight = yFactor * 2; // adjusted after
    var themeColors = chartColors();
    _fontColor = themeColors.text;
    var colorFullSun = '#ffff00';
    var colorFullDark = themeColors.fullDark;
    var points = [];
    var chartMin = sun.setStart.valueOf();
    var chartMax = sun.setEnd.valueOf();
    var chartRange = chartMax - chartMin;
    var maxY = 0;
    var minY = 0;

    function addPoint(m, name, color, underAxis) {
        var t = m.toDate();
        var o = {
            x: t,
            y: sunCalc.getPosition(t).altitude * yFactor,
            name: name,
            time: m.format(timeFormat),
            color: color,
            pct: (t.getTime() - chartMin) / chartRange
        };

        if (o.y > twilight) {
            o.color = colorFullSun;
        }
        if (o.y < -1 * twilight) {
            o.color = colorFullDark;
        }
        if (underAxis) {
            o.name = '<br>' + o.name;
            o.dataLabels = {
                verticalAlign: 'bottom'
            };
            o.color = colorFullSun; // hack for solar noon
        }
        if (o.y > maxY) maxY = o.y;
        if (o.y < minY) minY = o.y;
        points.push(o);
    }

    addPoint(sun.setStart, 'Sunset', themeColors.twilight);
    addPoint(sun.setEnd, 'Sunset', themeColors.twilight);
    addPoint(sun.rise, 'Sunrise', themeColors.twilight);
    addPoint(sun.noon, 'Solar Noon', themeColors.twilight, true);
    addPoint(sun.nadir, null);

    // console.log('min', minY, 'max', maxY, 'twi', twilight)
    twilight = 0.3 * maxY;
    // console.log(JSON.stringify(points));

    // fill in the rest
    var minutesBetweenPoints = 60;
    var firstPlot = moment(sun.setStart).add(minutesBetweenPoints, 'm'); // don't go past the end!
    var lastPlot = moment(sun.setEnd).subtract(minutesBetweenPoints, 'm'); // don't go past the end!
    /* eslint-disable no-unmodified-loop-condition */
    // eslint doesn't know that `time.add` mutates `time`
    for (var time = firstPlot; time <= lastPlot;) {
        addPoint(time, null) // nameless points
        time.add(minutesBetweenPoints, 'm')
    }
    // console.log('min', minY, 'max', maxY, 'twi', twilight)

    var minSun = 99;
    var maxSun = -99;
    for (var i = 0; i < points.length; i++) {
        var y = points[i].y;
        if (y < minSun) {
            minSun = y;
        }
        if (y > maxSun) {
            maxSun = y;
        }
    }

    points.sort(function(a, b) {
        return a.x < b.x ? -1 : 1
    })

    // console.table(v);

    Highcharts.setOptions({
        global: {
            useUTC: false
        }
    });

    var midnight = moment(sun.rise).set({
        hour: 0,
        minute: 0,
        second: 0
    });

    var midnightMs = midnight.toDate().getTime();

    var options = {
        chart: {
            type: 'areaspline',
            //spacingBottom: 50
            backgroundColor: 'transparent',
            style: {
                fontFamily: 'Roboto, "Helvetica Neue", "Calibri Light", sans-serif'
            }
        },
        title: {
            align: 'right',
            floating: true,
            style: {
                fontWeight: 'normal',
                color: _fontColor,
                fontSize: _fontSize,
                textAlign: 'right'
            },
            text: weekDayInfo,
            useHTML: true,
            verticalAlign: 'bottom',
            x: 0,
            y: -21
        },
        accessibility: {
            enabled: false
        },
        credits: {
            enabled: false
        },
        legend: {
            enabled: false
        },
        tooltip: {
            enabled: false
        },
        enableMouseTracking: false,
        xAxis: {
            type: 'datetime',
            tickLength: 35,
            tickPositions: [
                midnightMs - 60000,
                midnightMs + 60000
            ],
            labels: {
                useHTML: true,
                y: 14,
                x: 0,
                style: {
                    fontSize: _fontSize,
                    color: _fontColor
                },
                formatter: function() {
                    var tickMs = this.value;
                    var before = tickMs < midnight;
                    var tickTime = moment(tickMs);
                    var html = '{0}<br>{1}'.filledWith(tickTime.format('MMM D'), tickTime.format('ddd'));
                    // return '<span class="XLabel {0}" data-text="{^1}" data-before={0}>{^1}</span>'.filledWith(before ? "before" : "after", html);
                    return '<span class="XLabel {0}">{^1}</span>'.filledWith(before ? "before" : "after", html);
                }
            },
        },
        yAxis: {
            visible: false,
            max: maxSun + 5, // leave room for 'now'
            min: minSun - 0.5, // small gap under plot
            startOnTick: false,
            endOnTick: false
        },
        plotOptions: {
            areaspline: {
                enableMouseTracking: false,
                marker: {
                    enabled: false
                }
            }
        },
        series: [{
            data: points,
            tooltip: {
                enabled: false
            },
            dataLabels: {
                enabled: true,
                useHTML: true,
                allowOverlap: true,
                verticalAlign: 'bottom',
                formatter: function() {
                    var point = this.point;
                    var label = point.name ? (point.name + '<br>' + point.time) : null;
                    // (point.color ? point.color : '') +
                    // ' x ' +
                    // (point.name ? (point.name + '<br>' + point.time) : '');
                    // console.log('point', point, 'label', label, 'color', point.color)
                    return label;
                },
                align: 'center',
                zIndex: 4,
                style: {
                    color: _fontColor,
                    fontSize: _fontSize,
                    fontWeight: "normal",
                    textOutline: "1px 1px contrast",
                    backgroundColor: chartColors().bg
                }
            },
            fillColor: {
                linearGradient: {
                    x1: 0,
                    y1: 0,
                    x2: 1,
                    y2: 0
                },
                stops: points
                    .filter(function(p) {
                        return p.color
                    }).map(function(p) {
                        return [
                            p.pct,
                            p.color,
                        ]
                    }),
            },
            lineWidth: 0
        }]
    };

    try {
        _chart = Highcharts.chart('sunChart', options, function(chart) {
            showNowLine(chart, sun, timeFormat);
            alignLabels();
        });
    } catch (error) {
        // catch highcharts error to ensure it doesn't kill javascript
        console.log(error);
        console.log(sun);
    }
}

function alignLabels() {
    var labels = document.getElementsByClassName('XLabel');
    for (var i = 0; i < labels.length; i++) {
        var label = labels[i];
        // label.innerHTML = label.dataset.text;
        var before = label.classList.contains('before');
        if (before) {
            label.style.right = '5px';
        } else {
            label.style.left = '6px';
        }
    }
}

function showNowLine(chart, sun, timeFormat) {
    // console.log('updating now line');
    if (!chart.xAxis) {
        return;
    }

    var now = sun.now;
    chart.xAxis[0].removePlotLine('now');

    var timeFromSunset = sun.now.diff(sun.setStart, 'h', true);
    var timeToSunset = sun.setEnd.diff(sun.now, 'h', true);
    var align = 'center';
    if (timeFromSunset < 4) align = 'left';
    if (timeToSunset < 4) align = 'right';

    chart.xAxis[0].addPlotLine({
        value: now.toDate(),
        color: brandColor(),
        width: 1,
        id: 'now',
        zIndex: 5, //    zIndex: 0,
        label: {
            rotation: 0,
            text: 'Now ' + now.format(timeFormat),
            align: align,
            x: -1,
            style: {
                color: _fontColor,
                fontSize: _fontSize,
                fontWeight: "normal",
                textOutline: "2px 2px contrast",
                backgroundColor: chartColors().bg
            }
        }
    });
}
