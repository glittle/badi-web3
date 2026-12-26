<template>
    <div class="About">
        <article class="layout-padding">
            <h1 class="aboutTitle" data-page-heading>{{this.title}}</h1>
            <aside class=ShareThis aria-labelledby="shareThisHeading">
                <h2 id="shareThisHeading">Share this App!</h2>
                <img class=qr :alt="$msg('a11yQrCode')" src="/statics/qr.png" width="200" height="200">
                <a href="https://www.wondrous-badi.today/" itemprop="url">
                    <span>Open in any web browser:</span>
                    <span class=underline>Wondrous-Badi.Today</span>
                </a>
            </aside>
            <p>This web app is all about the <span itemprop="applicationCategory">Badíʿ (Wondrous) calendar</span>!
                It is free to use - share it with others!</p>
            <section class="moreOnSite" aria-labelledby="moreOnSiteHeading">
                <h2 id="moreOnSiteHeading">More on this site</h2>
                <ul>
                    <li><a href="/badiService" target="_blank" rel="noopener">Badíʿ date JSON service</a></li>
                    <li><a href="/llms.txt" target="_blank" rel="noopener">API &amp; AI docs</a></li>
                    <li><a href="https://mcp.wondrous-badi.today/" target="_blank" rel="noopener">Badíʿ Calendar MCP connector</a></li>
                    <li><a href="/images/" target="_blank" rel="noopener">Old Monthly Calendar posters</a></li>
                </ul>
            </section>
            <p>Please send suggestions and comments to
                <span itemprop="author" itemscope itemtype="http://schema.org/Person">
                    <span itemprop="name"><a href="mailto:glen.little@gmail.com">Glen Little</a></span>.</span>
            </p>
            <p>
                To financially support ongoing development, please find Glen at <a target="_blank"
                    href="https://patreon.com/GlenLittle">Patreon</a>.
                <br>
                <a href="https://patreon.com/GlenLittle" title="Support Glen at Patreon" target="_blank"><img
                        alt="Patreon" src="/statics/patreon.png" width="124" height="40"></a>
            </p>
            <p>
                <span>Version <span itemprop="softwareVersion">{{version}}</span> (built {{versionAge}} - <button type="button" class="reload"
                        v-on:click="reload">force a reload now</button>)</span>
            </p>
            <p class="aboutDocs">
                <router-link to="/changelog">What's new</router-link>
                <router-link to="/guide">Guide to this website</router-link>
            </p>
        </article>
        <!-- <iframe class="statusDoc" src="https://docs.google.com/document/d/1Q1RtnOocBjW917CHceBbJPSljlDSN5GaZLBp5pu2inA/pub?embedded=false"></iframe>
        <div class="callbackLog">
            <p><strong>Debug log</strong></p>
            <div v-html="callbackLog || 'No server callback yet'"></div>
        </div> -->
    </div>
</template>
<style src="./About.vue.css"></style>
<script>
    import moment from 'moment-timezone'
    import versionInfo from '../../root/version.json'
    import { reloadWithNotice } from '../scripts/swHandler'

    function versionAge(buildDate) {
        var parsed = moment(buildDate, '_ MMM D YYYY HH:mm:ss _Z')
        if (!parsed.isValid()) parsed = moment(new Date(buildDate))
        return parsed.fromNow()
    }

    export default {
        data () {
            return {
                title: 'About',
                icon: 'info'
            }
        },
        computed: {
            version () {
                return versionInfo.version;
            },
            versionAge () {
                return versionAge(versionInfo.buildDate);
            },
            callbackLog () {
                return window._messageBus.serverCallbackLog.join('<br>');
            }

        },
        methods: {
            reload () {
                // skip cache?
                try {
                    navigator.serviceWorker.controller.postMessage('reloading');
                } catch (error) {
                    // ignore errors
                }
                reloadWithNotice('Reloading…');
                return false;
            }
        }
    }

</script>