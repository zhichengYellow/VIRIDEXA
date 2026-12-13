package org.viridexa.api.agent;

import com.zaxxer.hikari.HikariDataSource;
import java.util.*;
import java.util.function.Function;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

/** One atomic compare-and-set per mutation. A stale writer never gets permission to send. */
final class ModelLedger implements AutoCloseable {
    private final HikariDataSource pool = new HikariDataSource();
    private final JdbcTemplate jdbc;
    private final JsonMapper json = JsonMapper.builder().build();

    ModelLedger(String url,String username,String password) {
        pool.setJdbcUrl(url);
        pool.setUsername(username);
        pool.setPassword(password);
        pool.setPoolName("openrouter-admission");
        pool.setMaximumPoolSize(1);
        pool.setMinimumIdle(0);
        pool.setConnectionTimeout(5000);
        pool.setInitializationFailTimeout(-1);
        jdbc=new JdbcTemplate(pool);
        jdbc.setQueryTimeout(4);
    }

    @SuppressWarnings("unchecked")
    <T>T apply(boolean readOnly,Function<Map<String,Object>,T> work) {
        try {
            var row=jdbc.queryForMap("SELECT revision,ledger,ROUND(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000) AS now_ms FROM agent_model_budget WHERE id=1");
            Map<String,Object> state=json.readValue((String)row.get("ledger"),Map.class);
            long now=((Number)row.get("now_ms")).longValue();
            if(!(state.get("attempts") instanceof List<?> attempts) || !(state.get("recent") instanceof List<?>)
                || !(state.get("day") instanceof String) || !(state.get("stopped") instanceof Boolean))
                throw new IllegalStateException();
            // Bounded audit history. No question, token, email address or API key is stored.
            attempts.removeIf(a->((Number)((Map<?,?>)a).get("at")).longValue()<now-31L*86400000);
            state.put("now",now);
            T result=work.apply(state);
            state.remove("now");
            if(!readOnly && jdbc.update("UPDATE agent_model_budget SET ledger=?,revision=revision+1 WHERE id=1 AND revision=?",
                    json.writeValueAsString(state),row.get("revision"))!=1)throw new IllegalStateException();
            return result;
        } catch(OpenAiModelProvider.ProviderException e){throw e;}
        catch(Exception e){throw new OpenAiModelProvider.ProviderException("MODEL_BUDGET_STORAGE_UNAVAILABLE");}
    }
    @Override public void close(){pool.close();}
}
