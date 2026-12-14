/*
   Licensed to the Apache Software Foundation (ASF) under one or more
   contributor license agreements.  See the NOTICE file distributed with
   this work for additional information regarding copyright ownership.
   The ASF licenses this file to You under the Apache License, Version 2.0
   (the "License"); you may not use this file except in compliance with
   the License.  You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/
var showControllersOnly = false;
var seriesFilter = "";
var filtersOnlySampleSeries = true;

/*
 * Add header in statistics table to group metrics by category
 * format
 *
 */
function summaryTableHeader(header) {
    var newRow = header.insertRow(-1);
    newRow.className = "tablesorter-no-sort";
    var cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 1;
    cell.innerHTML = "Requests";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 3;
    cell.innerHTML = "Executions";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 7;
    cell.innerHTML = "Response Times (ms)";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 1;
    cell.innerHTML = "Throughput";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 2;
    cell.innerHTML = "Network (KB/sec)";
    newRow.appendChild(cell);
}

/*
 * Populates the table identified by id parameter with the specified data and
 * format
 *
 */
function createTable(table, info, formatter, defaultSorts, seriesIndex, headerCreator) {
    var tableRef = table[0];

    // Create header and populate it with data.titles array
    var header = tableRef.createTHead();

    // Call callback is available
    if(headerCreator) {
        headerCreator(header);
    }

    var newRow = header.insertRow(-1);
    for (var index = 0; index < info.titles.length; index++) {
        var cell = document.createElement('th');
        cell.innerHTML = info.titles[index];
        newRow.appendChild(cell);
    }

    var tBody;

    // Create overall body if defined
    if(info.overall){
        tBody = document.createElement('tbody');
        tBody.className = "tablesorter-no-sort";
        tableRef.appendChild(tBody);
        var newRow = tBody.insertRow(-1);
        var data = info.overall.data;
        for(var index=0;index < data.length; index++){
            var cell = newRow.insertCell(-1);
            cell.innerHTML = formatter ? formatter(index, data[index]): data[index];
        }
    }

    // Create regular body
    tBody = document.createElement('tbody');
    tableRef.appendChild(tBody);

    var regexp;
    if(seriesFilter) {
        regexp = new RegExp(seriesFilter, 'i');
    }
    // Populate body with data.items array
    for(var index=0; index < info.items.length; index++){
        var item = info.items[index];
        if((!regexp || filtersOnlySampleSeries && !info.supportsControllersDiscrimination || regexp.test(item.data[seriesIndex]))
                &&
                (!showControllersOnly || !info.supportsControllersDiscrimination || item.isController)){
            if(item.data.length > 0) {
                var newRow = tBody.insertRow(-1);
                for(var col=0; col < item.data.length; col++){
                    var cell = newRow.insertCell(-1);
                    cell.innerHTML = formatter ? formatter(col, item.data[col]) : item.data[col];
                }
            }
        }
    }

    // Add support of columns sort
    table.tablesorter({sortList : defaultSorts});
}

$(document).ready(function() {

    // Customize table sorter default options
    $.extend( $.tablesorter.defaults, {
        theme: 'blue',
        cssInfoBlock: "tablesorter-no-sort",
        widthFixed: true,
        widgets: ['zebra']
    });

    var data = {"OkPercent": 0.0, "KoPercent": 100.0};
    var dataset = [
        {
            "label" : "FAIL",
            "data" : data.KoPercent,
            "color" : "#FF6347"
        },
        {
            "label" : "PASS",
            "data" : data.OkPercent,
            "color" : "#9ACD32"
        }];
    $.plot($("#flot-requests-summary"), dataset, {
        series : {
            pie : {
                show : true,
                radius : 1,
                label : {
                    show : true,
                    radius : 3 / 4,
                    formatter : function(label, series) {
                        return '<div style="font-size:8pt;text-align:center;padding:2px;color:white;">'
                            + label
                            + '<br/>'
                            + Math.round10(series.percent, -2)
                            + '%</div>';
                    },
                    background : {
                        opacity : 0.5,
                        color : '#000'
                    }
                }
            }
        },
        legend : {
            show : true
        }
    });

    // Creates APDEX table
    createTable($("#apdexTable"), {"supportsControllersDiscrimination": true, "overall": {"data": [0.0, 500, 1500, "Total"], "isController": false}, "titles": ["Apdex", "T (Toleration threshold)", "F (Frustration threshold)", "Label"], "items": [{"data": [0.0, 500, 1500, "KRS aggregate report (20%)"], "isController": false}, {"data": [0.0, 500, 1500, "KRS paginated search (70%)"], "isController": false}, {"data": [0.0, 500, 1500, "Submit KRS (10%)"], "isController": false}, {"data": [0.0, 500, 1500, "Login"], "isController": false}]}, function(index, item){
        switch(index){
            case 0:
                item = item.toFixed(3);
                break;
            case 1:
            case 2:
                item = formatDuration(item);
                break;
        }
        return item;
    }, [[0, 0]], 3);

    // Create statistics table
    createTable($("#statisticsTable"), {"supportsControllersDiscrimination": true, "overall": {"data": ["Total", 174, 174, 100.0, 7.379310344827588, 0, 183, 0.0, 4.0, 107.25, 127.5, 1.5556270786396311, 1.3536215126908773, 0.09469474730000357], "isController": false}, "titles": ["Label", "#Samples", "FAIL", "Error %", "Average", "Min", "Max", "Median", "90th pct", "95th pct", "99th pct", "Transactions/s", "Received", "Sent"], "items": [{"data": ["KRS aggregate report (20%)", 31, 31, 100.0, 2.5161290322580645, 1, 5, 2.0, 4.0, 5.0, 5.0, 0.3270939287146264, 0.0843289034967396, 0.0408867410893283], "isController": false}, {"data": ["KRS paginated search (70%)", 117, 117, 100.0, 0.0, 0, 0, 0.0, 0.0, 0.0, 0.0, 1.0994897239998873, 1.2833345226851982, 0.0], "isController": false}, {"data": ["Submit KRS (10%)", 16, 16, 100.0, 3.0625, 2, 6, 3.0, 4.600000000000001, 6.0, 6.0, 0.1812004530011325, 0.046715741789354476, 0.04830832389580974], "isController": false}, {"data": ["Login", 10, 10, 100.0, 115.7, 106, 183, 109.0, 175.60000000000002, 183.0, 183.0, 0.3813009990086174, 0.10388962765957448, 0.09346342846793258], "isController": false}]}, function(index, item){
        switch(index){
            // Errors pct
            case 3:
                item = item.toFixed(2) + '%';
                break;
            // Mean
            case 4:
            // Mean
            case 7:
            // Median
            case 8:
            // Percentile 1
            case 9:
            // Percentile 2
            case 10:
            // Percentile 3
            case 11:
            // Throughput
            case 12:
            // Kbytes/s
            case 13:
            // Sent Kbytes/s
                item = item.toFixed(2);
                break;
        }
        return item;
    }, [[0, 0]], 0, summaryTableHeader);

    // Create error table
    createTable($("#errorsTable"), {"supportsControllersDiscrimination": false, "titles": ["Type of error", "Number of errors", "% in errors", "% in all samples"], "items": [{"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Permata&amp;page47&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Kusuma&amp;page37&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Putri&amp;page48&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Lestari&amp;page8&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Pratama&amp;page21&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qCitra Utami&amp;page97&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Permata&amp;page72&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qBagas Permata&amp;page23&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qMade Nugraha&amp;page7&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qIntan Permata&amp;page33&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qCitra Saputra&amp;page55&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qHana Lestari&amp;page22&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Ramadhan&amp;page70&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Lestari&amp;page36&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qBagas Nugraha&amp;page81&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qMade Ramadhan&amp;page100&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Kusuma&amp;page29&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qGalih Putri&amp;page100&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qMade Kusuma&amp;page7&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Putri&amp;page65&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qGalih Ramadhan&amp;page46&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Saputra&amp;page14&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Putri&amp;page84&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Utami&amp;page71&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Setiawan&amp;page7&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qZahra Ramadhan&amp;page29&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Utami&amp;page6&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Setiawan&amp;page44&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Kusuma&amp;page34&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qSalsa Nugraha&amp;page81&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qDimas Nugraha&amp;page75&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Pratama&amp;page49&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Kusuma&amp;page67&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Utami&amp;page72&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Putri&amp;page55&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Wijaya&amp;page37&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Putri&amp;page12&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qAlya Permata&amp;page67&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qZahra Lestari&amp;page98&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Nugraha&amp;page86&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qRaka Lestari&amp;page32&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qFarah Nugraha&amp;page9&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qSalsa Putri&amp;page20&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qAlya Setiawan&amp;page25&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Ramadhan&amp;page47&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Permata&amp;page92&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Utami&amp;page76&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Nugraha&amp;page66&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qVina Pratama&amp;page28&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qIntan Lestari&amp;page20&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Permata&amp;page11&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qHana Wijaya&amp;page22&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Hidayat&amp;page83&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qIntan Hidayat&amp;page98&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qFarah Utami&amp;page91&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qSalsa Setiawan&amp;page41&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qMade Putri&amp;page30&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Ramadhan&amp;page79&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Saputra&amp;page45&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Ramadhan&amp;page9&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qDimas Saputra&amp;page80&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qVina Setiawan&amp;page31&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Hidayat&amp;page39&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Ramadhan&amp;page59&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Pratama&amp;page63&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Putri&amp;page69&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qCitra Lestari&amp;page4&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qRaka Ramadhan&amp;page76&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Lestari&amp;page84&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Lestari&amp;page46&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qAlya Lestari&amp;page7&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qCitra Hidayat&amp;page66&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qAlya Lestari&amp;page8&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qRaka Kusuma&amp;page89&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qVina Lestari&amp;page100&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Wijaya&amp;page71&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qFarah Ramadhan&amp;page92&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qSalsa Putri&amp;page50&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Kusuma&amp;page15&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Hidayat&amp;page61&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qGalih Saputra&amp;page67&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Hidayat&amp;page64&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Utami&amp;page23&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qVina Wijaya&amp;page64&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qHana Wijaya&amp;page48&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Setiawan&amp;page53&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Saputra&amp;page34&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qGalih Permata&amp;page96&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 34: http://127.0.0.1:8080/api/krs?qEka Pratama&amp;page94&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qSalsa Setiawan&amp;page27&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qHana Saputra&amp;page70&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qZahra Hidayat&amp;page90&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Nugraha&amp;page77&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qZahra Putri&amp;page43&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Lestari&amp;page63&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["401/Unauthorized", 57, 32.758620689655174, 32.758620689655174], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qAlya Utami&amp;page70&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qLaras Saputra&amp;page22&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qVina Nugraha&amp;page50&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qBagas Wijaya&amp;page64&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Saputra&amp;page15&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Wijaya&amp;page46&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qTegar Hidayat&amp;page91&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Putri&amp;page95&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qJihan Ramadhan&amp;page96&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qMade Permata&amp;page58&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qFarah Lestari&amp;page20&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qAlya Kusuma&amp;page89&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qBagas Lestari&amp;page33&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qWahyu Lestari&amp;page2&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qHana Setiawan&amp;page73&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qIntan Lestari&amp;page37&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Utami&amp;page91&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qDimas Hidayat&amp;page51&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qFarah Lestari&amp;page28&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qZahra Setiawan&amp;page40&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qSalsa Ramadhan&amp;page6&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}, {"data": ["Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 35: http://127.0.0.1:8080/api/krs?qRaka Kusuma&amp;page84&amp;limit25", 1, 0.5747126436781609, 0.5747126436781609], "isController": false}]}, function(index, item){
        switch(index){
            case 2:
            case 3:
                item = item.toFixed(2) + '%';
                break;
        }
        return item;
    }, [[1, 1]]);

        // Create top5 errors by sampler
    createTable($("#top5ErrorsBySamplerTable"), {"supportsControllersDiscrimination": false, "overall": {"data": ["Total", 174, 174, "401/Unauthorized", 57, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Permata&amp;page47&amp;limit25", 1, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Kusuma&amp;page37&amp;limit25", 1, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Putri&amp;page48&amp;limit25", 1, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Lestari&amp;page8&amp;limit25", 1], "isController": false}, "titles": ["Sample", "#Samples", "#Errors", "Error", "#Errors", "Error", "#Errors", "Error", "#Errors", "Error", "#Errors", "Error", "#Errors"], "items": [{"data": ["KRS aggregate report (20%)", 31, 31, "401/Unauthorized", 31, "", "", "", "", "", "", "", ""], "isController": false}, {"data": ["KRS paginated search (70%)", 117, 117, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Permata&amp;page47&amp;limit25", 1, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qNadia Kusuma&amp;page37&amp;limit25", 1, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Putri&amp;page48&amp;limit25", 1, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Lestari&amp;page8&amp;limit25", 1, "Non HTTP response code: java.net.URISyntaxException/Non HTTP response message: Illegal character in query at index 36: http://127.0.0.1:8080/api/krs?qKevin Pratama&amp;page21&amp;limit25", 1], "isController": false}, {"data": ["Submit KRS (10%)", 16, 16, "401/Unauthorized", 16, "", "", "", "", "", "", "", ""], "isController": false}, {"data": ["Login", 10, 10, "401/Unauthorized", 10, "", "", "", "", "", "", "", ""], "isController": false}]}, function(index, item){
        return item;
    }, [[0, 0]], 0);

});
