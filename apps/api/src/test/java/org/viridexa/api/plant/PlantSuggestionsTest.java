package org.viridexa.api.plant;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class PlantSuggestionsTest {
 @Test void blankInputDoesNotQuery(){var mapper=mock(PlantMapper.class);assertTrue(new PlantService(mapper).suggestions(" ",6).isEmpty());verifyNoInteractions(mapper);}
 @Test void escapesLiteralWildcardsAndUsesBoundedPrefix(){var mapper=mock(PlantMapper.class);new PlantService(mapper).suggestions(" A_%! ",6);verify(mapper).suggestions("A_%!","A!_!%!!%",6);verify(mapper,never()).countPlants(any());}
 @Test void invalidLimitsAndControlCharactersAreRejected(){var service=new PlantService(mock(PlantMapper.class));assertThrows(IllegalArgumentException.class,()->service.suggestions("银",9));assertThrows(IllegalArgumentException.class,()->service.suggestions("银\n杏",6));assertThrows(IllegalArgumentException.class,()->service.suggestions("x".repeat(81),6));}

 @Test void showcaseAliasesUsePublicSearchAndPreserveUserQuery(){
  for(var pair:java.util.Map.of("水稻","Oryza sativa","玉米","Zea mays").entrySet()){
   var mapper=mock(PlantMapper.class);
   var service=new PlantService(mapper);
   String term=pair.getValue();
   service.suggestions(pair.getKey(),5);
   verify(mapper).suggestions(term,term+"%",5);
   assertEquals(pair.getKey(),service.search(pair.getKey(),5).query());
   assertEquals(pair.getKey(),service.searchAfter(pair.getKey(),5,10).query());
   verify(mapper,times(2)).countPlants(term);
   verify(mapper).searchPlants(term,5);
   verify(mapper).searchPlantsAfter(term,6,10);
   verifyNoMoreInteractions(mapper);
  }
 }
 @Test void longerNamesAreNotRewrittenAsShowcasePlants(){
  var mapper=mock(PlantMapper.class);
  new PlantService(mapper).search("玉米草",5);
  verify(mapper).searchPlants("玉米草",5);
 }
}
