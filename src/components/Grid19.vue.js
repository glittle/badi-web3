// import badiCalc from '../scripts/badiCalc'

export default {
    data() {
        return {}
    },
    props: {
        info: Object
    },
    computed: {
        showDelayed() {
            var vue = this;
            var dummy = this.$store.state.pulseNum;
            var info = this.info || {};
            // Depend on the date fields as well as the pulse. The parent can
            // pass a new day while this computed would otherwise reuse a
            // cached pulse number and leave the highlighted cell behind.
            var infoKey = [info.mode, info.num, info.month, info.ayyamiha, info.elementNum, info.desc, info.mid].join('\0');
            // console.log('grid', dummy);
            setTimeout(function() {
                var grid = vue.$el;
                var info = vue.info;
                if (!grid || !info) return;
                var numToShow = info.ayyamiha ? info.ayyamiha : 19;
                for (var c = 1; c <= 19; c++) {
                    var cell = grid.getElementsByClassName('cell' + c)[0];
                    if (c > numToShow) {
                        cell.style.visibility = 'hidden';
                        continue;
                    } else {
                        cell.style.visibility = 'visible'
                        if (info.num === 0 && c === 18) {
                            cell.classList.add("ayyamiha");
                        }
                    }

                    var a = cell.getElementsByClassName('a')[0];
                    a.innerText = c;
                    // var b = cell.getElementsByClassName('b')[0];
                    // b.innerText = c;
                    cell.classList.remove('past');
                    cell.classList.remove('now');
                    cell.classList.remove('future');
                    cell.classList.remove('hd');

                    if (c === info.num) {
                        cell.classList.add('now');
                        // } else if (c < info.num) {
                        //     cell.classList.add('past');
                    } else {
                        cell.classList.add('past');
                        //cell.classList.add('future');
                    }

                    if (info.mode === 'month' && info.month) {
                        var thisBDateCode = info.month + '.' + c;
                        var hdInfo = window._days.find(d => d.Type[0] === 'H' && d.BDateCode === thisBDateCode);
                        // console.log(info, hdInfo, thisBDateCode);
                        if (hdInfo) {
                            cell.classList.add('hd');
                        }
                    }

                }

            }, 0);

            return dummy + '\0' + infoKey;
        }
    },
    mounted: function() {
        // this.showMe;
    },
    methods: {}
}
