package org.viridexa.api.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
@ConditionalOnProperty(name = "viridexa.site.enabled", havingValue = "true")
class RenderSiteController {
    static final String[] PUBLIC_PATHS = {
        "/", "/explore", "/plants/{id:[0-9]+}", "/knowledge-graph", "/workbench", "/assistant",
        "/technology", "/login", "/register", "/account", "/review", "/index.html",
        "/assets/**", "/botanical/**", "/media/**", "/support/**", "/botanical-release.json",
        "/engineering-evidence.json", "/predeploy-evidence.json"
    };

    @GetMapping({"/", "/explore", "/plants/{id:[0-9]+}", "/knowledge-graph", "/workbench",
            "/assistant", "/technology", "/login", "/register", "/account", "/review"})
    String spa() {
        return "forward:/index.html";
    }
}
