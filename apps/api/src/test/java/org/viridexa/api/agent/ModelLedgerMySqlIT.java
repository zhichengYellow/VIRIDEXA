package org.viridexa.api.agent;

import static org.junit.jupiter.api.Assertions.*;
import java.nio.file.Path;
import java.time.Clock;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Disposable loopback schema only. No calls to OpenRouter. */
class ModelLedgerMySqlIT {
 @TempDir Path tmp;
 private ModelLedger open(){
  int port=Integer.parseInt(System.getenv("VX_LEDGER_PORT"));
  return new ModelLedger("jdbc:mysql://127.0.0.1:"+port+"/ledger_test?useSSL=false&allowPublicKeyRetrieval=true",
    "quota_fixture",System.getenv("VX_LEDGER_PASSWORD"));
 }
 private OpenRouterBudget budget(ModelLedger db){
  var budget=new OpenRouterBudget(tmp,Clock.systemUTC());
  budget.persistIn(db);return budget;
 }
 @Test void concurrentAdmissionRestartFailedRequestsAndStopPersist() throws Exception {
  try(var a=open();var b=open();var pool=Executors.newFixedThreadPool(2)){
   var first=budget(a);var second=budget(b);
   assertEquals(0,first.status().get("usedToday"));
   var barrier=new CyclicBarrier(2);
   var left=pool.submit(()->{barrier.await();return first.reserve();});
   var right=pool.submit(()->{barrier.await();return second.reserve();});
   int accepted=0;String ticket=null;
   for(var f:java.util.List.of(left,right)){
    try{ticket=f.get(10,TimeUnit.SECONDS);accepted++;}
    catch(ExecutionException ex){assertInstanceOf(OpenAiModelProvider.ProviderException.class,ex.getCause());}
   }
   assertEquals(1,accepted);
   first.result(ticket,"UNAVAILABLE",null,null,"FAILED");
  }
  try(var db=open()){
   var next=budget(db);
   assertEquals(1,next.status().get("usedToday"));
   for(int i=1;i<5;i++)next.result(next.reserve(),"fixture:free",10L,2L,"0");
   assertEquals("MODEL_MINUTE_QUOTA_EXHAUSTED",assertThrows(OpenAiModelProvider.ProviderException.class,next::reserve).getCode());
   next.trip("MODEL_NONZERO_OR_UNKNOWN_COST");
  }
  try(var db=open()){
   var next=new OpenRouterBudget(tmp.resolve("new-runtime"),Clock.systemUTC());
   next.persistIn(db);
   assertEquals(true,next.status().get("killSwitch"));
   assertEquals("MODEL_KILL_SWITCH",assertThrows(OpenAiModelProvider.ProviderException.class,next::reserve).getCode());
  }
 }
}
