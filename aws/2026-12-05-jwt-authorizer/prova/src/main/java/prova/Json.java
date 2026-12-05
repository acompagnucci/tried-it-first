package prova;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Scrive in JSON gli header e i claim dei token: stringhe, numeri, liste e mappe. */
final class Json {

    private Json() {
    }

    static String scrivi(Object valore) {
        return switch (valore) {
            case String testo -> '"' + testo.replace("\\", "\\\\").replace("\"", "\\\"") + '"';
            case Number numero -> numero.toString();
            case List<?> lista -> lista.stream().map(Json::scrivi)
                    .collect(Collectors.joining(",", "[", "]"));
            case Map<?, ?> mappa -> mappa.entrySet().stream()
                    .map(voce -> scrivi(voce.getKey().toString()) + ":" + scrivi(voce.getValue()))
                    .collect(Collectors.joining(",", "{", "}"));
            default -> throw new IllegalArgumentException("Tipo non previsto: " + valore.getClass());
        };
    }
}
