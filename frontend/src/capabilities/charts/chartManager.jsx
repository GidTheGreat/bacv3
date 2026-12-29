import { useEffect, useState, useRef } from "react";

import {
  Box,
  Paper,
  Button,
  IconButton,
  TextField,
  Typography,
  ToggleButton,
  Popover,
  FormControlLabel,
  RadioGroup,
  Radio,
  Stack
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import Tooltip from '@mui/material/Tooltip';
import ZoomOutMapIcon from '@mui/icons-material/ZoomOutMap';

import {createChart, CandlestickSeries, createTextWatermark} from 'lightweight-charts';
import CloseIcon from "@mui/icons-material/Close";

import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import BarChartIcon from "@mui/icons-material/BarChart";
import VerticalAlignCenterIcon from "@mui/icons-material/VerticalAlignCenter";

import { getCapabilities } from "../../registry";
import DrawingLayer from "../../UI/drawings/drawingLayer";
import { FootprintPrimitive } from "./footprintPrimitive";
import ChartDrawingsControls from "./chartDrawingsControls";
import useChartStore from "../../stores/chartStore";
import useReplayStore from "../../stores/replayStore";
import Buttons from "./buttons";
import useTradeStore from "../../stores/tradeStore";
import useAppStore from "../../stores/appStore";
import useSwingStore from "../../stores/swingStore";

import  inferTrend from '../marketInterpretation/inferTrend';
import MarketAnalysisPopper from '../marketInterpretation/marketAnalysisPopper';


function ChartSeries({chartId,chartRef, fpRef}){
    //console.count("in usechart",chartRef)
    const candle = useChartStore(s=>s.selection[chartId].candle)
    const activeSeries = useChartStore(s=>s.selection[chartId].activeSeries)
    
    const setActiveSeries =useChartStore(s=>s.setActiveSeries)
    const chartReady  =useChartStore(s=>s.selection[chartId].ready)
    /*console.log("SERIES RENDER:", {
        chartId,
        candle,
        chartReady,
        activeSeries,
        chartRef: chartRef.current
    });*/
    
    
    useEffect(() => {
        if (!chartReady || !chartRef.current) return;

        let series;

        if (candle === "japanese") {
            series = chartRef.current.addSeries(
                CandlestickSeries,
                {
                    upColor: "#26a69a",
                    downColor: "#ef5350",
                    borderVisible: false,
                    wickUpColor: "#26a69a",
                    wickDownColor: "#ef5350",
                }
            );
          series.attachPrimitive(fpRef.current)
        } 

        setActiveSeries(chartId, series);

        return () => {
            if (chartRef.current && series) {
                chartRef.current.removeSeries(series);
            }

            setActiveSeries(chartId, null);
        };

    }, [candle, chartReady]);
        
    

}

function updatePnl(k1, pnlData, replayStateDeets) {
  
  const runningTrades = useTradeStore.getState().runningTrades;
  const thisMarketTrades = runningTrades.filter(runningTrade => runningTrade.key == k1);
  const currentCandle = pnlData[replayStateDeets.cursor-1];

  // If there's no candle data yet, abort to prevent crashes
  if (!currentCandle) return; 

  let drawDown = false;
  const newMarketTrades = []
  for (const thisMarketTrade of thisMarketTrades){
    const currentPrice = currentCandle.close;
    const entryPrice = thisMarketTrade.entryPrice;
    const size = thisMarketTrade.positionSize;

    if (thisMarketTrade.candleStartTime/1000 > currentCandle.time){
      continue;
    }
    // Calculate PnL with flawless sign mapping for both directions
    const newPnl = thisMarketTrade.direction === "buy" 
      ? ((currentPrice - entryPrice)/entryPrice * size) - (size*0.001)
      : ((entryPrice - currentPrice)/entryPrice * size) - (size*0.001);

    if (newPnl < 0 && Math.abs(newPnl) > useTradeStore.getState().accBalance[useTradeStore.getState().accType]){
      drawDown = true
      
    }
    newMarketTrades.push({
      ...thisMarketTrade,
      pnl: Number(newPnl.toFixed(7)), // Keep decimal precision clean for your MUI UI
      exitPrice: currentPrice,
      candleExitTime: currentCandle.time*1000
    });
  }

  useTradeStore.getState().modifyPnl(newMarketTrades)
  if (drawDown){
    useAppStore.getState().setNotification("Fail,losses exceed account balance closing all trades");
    useTradeStore.getState().setAccBalance(useTradeStore.getState().accType,0);
    newMarketTrades.forEach(trade=>useTradeStore.getState().closeRunningTrade(trade.id));
    
  }
}

function saveToCSV(data, filename = "candles.csv") {
  console.log("saving")
    if (!Array.isArray(data) || data.length === 0) {
        throw new Error("Data must be a non-empty array");
    }

    const headers = [...new Set(data.flatMap(obj => Object.keys(obj)))];

    const escapeCSV = value => {
        if (value === null || value === undefined) return "";

        const str = typeof value === "object"
            ? JSON.stringify(value)
            : String(value);

        return `"${str.replace(/"/g, '""')}"`;
    };

    const csv = [
        headers.map(escapeCSV).join(","),
        ...data.map(row =>
            headers.map(h => escapeCSV(row[h])).join(",")
        )
    ].join("\r\n");

    const blob = new Blob([csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
}

// Usage



function ChartData({ chartId, fpRef, chartRef, containerRef, watermarkRef }) {
   const swings = useSwingStore(s => s.swings);
   useEffect(() => {
  //console.log("swings:", JSON.stringify(swings));
  //console.log("isEmpty:", Object.keys(swings).length === 0);
}, [swings]);

   /*const swingsIdentifier = useRef(null);
   
    if (swingsIdentifier.current == null){
      swingsIdentifier.current = new SwingsIdentifier(useSwingStore)
    }*/
    const replayState = useReplayStore(s => s.replayState);
    const replayActive = useReplayStore(s=>s.replayActive);
    const setReplayState = useReplayStore(s => s.setReplayState);

    const activeSeries = useChartStore(
        s => s.selection[chartId]?.activeSeries
    )

    const selection = useChartStore(
        s => s.selection[chartId]
    )

    const chartReady = useChartStore(
        s => s.selection[chartId]?.ready
    )

    const k1 = selection
        ? `${selection.platform}|${selection.trade}|${selection.symbol}`
        : null

    const tf = selection?.timeframe

    const data = useChartStore(
        s => s.data?.[k1]?.[tf]
    )
    const renderdata = data?.data

    const data2 = useChartStore(
        s => s.data?.[k1]?.["1min"]
    );
    const pnlData = data2?.data;
    const replayStateDeets = replayState[k1];

    
    
    function getOffset(tf, minuteCursor){
      if (tf.startsWith("1m")){
        return minuteCursor
      } else if (tf.startsWith("5m")){
        return Math.floor(minuteCursor/5)
      } else if (tf.startsWith("15m")){
        return Math.floor(minuteCursor/15)
      } else if (tf.startsWith("30m")){
        return Math.floor(minuteCursor/30)
      } else if (tf.startsWith("1h")){
        return Math.floor(minuteCursor/60)
      } else if (tf.startsWith("4h")){
        return Math.floor(minuteCursor/240)
      }

    }


    
    
    useEffect(() => {
        if (!chartReady || !activeSeries ) return;
       
        const watermark = watermarkRef.current;

        if (!renderdata?.length) {

            activeSeries.setData([]);

            watermark?.applyOptions({
                visible: true,
            });

            return;
        }

        watermark?.applyOptions({
            visible: false,
        });
        if (replayActive) {
            if (!replayStateDeets) return;
            const swingKey = `${k1}|${tf}`;
          

            const offset = getOffset(
                tf,
                replayStateDeets.cursor
            );
            updatePnl(k1, pnlData, replayStateDeets)
            const replayData = renderdata.slice(0, offset);
            
            //saveToCSV(replayData, "market-data.csv");
            //console.log("SWINGS:", swingsGen.swings[k1]?.[tf])
            activeSeries.setData(replayData);

            fpRef.current?.setData(replayData);

        } else {
            activeSeries.setData(renderdata);

            fpRef.current?.setData(renderdata);
        }

    }, [
        chartReady,
        activeSeries,
        renderdata,
        replayActive,
        replayStateDeets?.cursor,
        tf
    ]);

    return null
}



function ChartControls({chartId,handleDestroyChart}){
  
  return (
    <>
      
        <Box  sx={{
            position: 'absolute',
            left: 5,
            top: 10,
            zIndex: 10,
            borderRadius: 50,
            backgroundColor: 'background.paper',
                opacity: 0.75,

            '&:hover': {
              opacity: 1,
              backgroundColor: 'background.paper',
            },
            
          }}>
            <Buttons chartId={chartId} />
            
          </Box>

        
        
        <Tooltip >
          <Box size="small" sx={{
            position: 'absolute',
            right: 50,
            top: 10,
            zIndex: 10,
            borderRadius: 50,
            backgroundColor: 'background.paper',
                opacity: 0.75,

            '&:hover': {
              opacity: 1,
              backgroundColor: 'background.paper',
            },
            
          }}>
            <ChartDrawingsControls chartId={chartId} />
          </Box>

        </Tooltip>
        
        
        <Tooltip title="Destroy Chart">
          <IconButton size="small" sx={{
            position: 'absolute',
            right: 10,
            top: 10,
            zIndex: 10,
            backgroundColor: 'background.paper',
                opacity: 0.75,

            '&:hover': {
              opacity: 1,
              backgroundColor: 'background.paper',
            },
            
          }}
          onClick={handleDestroyChart}>
            <CloseIcon />
          </IconButton>
        </Tooltip>
        
      
    </>
  )
}

function ChartScroll({chartRef}){
  return (
    <>
      <Tooltip title="Fit Content">
        <IconButton
          size="small"
          aria-label="Fit content"
          sx={{
              position: 'absolute',
              right: 60,
              bottom: 30,
              zIndex: 10,
              backgroundColor: 'background.paper',
              opacity: 0.75,

              '&:hover': {
                opacity: 1,
                backgroundColor: 'background.paper',
              },
            }}
          onClick={
              ()=>{
                chartRef.current.timeScale().fitContent();
              }
            }
        >
          <ZoomOutMapIcon />
        </IconButton>
        </Tooltip>

        <Tooltip title="Go to Latest">
        <IconButton
            size="small"
            aria-label="Go to latest"
            sx={{
              position: 'absolute',
              right: 10,
              bottom: 30,
              zIndex: 10,
              backgroundColor: 'background.paper',
              opacity: 0.75,

              '&:hover': {
                opacity: 1,
                backgroundColor: 'background.paper',
              },
            }}
            onClick={
              ()=>{
                chartRef.current.timeScale().scrollToRealTime();
              }
            }
          >
            <KeyboardDoubleArrowRightIcon />
          </IconButton>
          </Tooltip>

          <Tooltip title="Pricescale FitScreen">
            <IconButton
                size="small"
                aria-label="Go to latest"
                sx={{
                  position: 'absolute',
                  right: 110,
                  bottom: 30,
                  zIndex: 10,
                  backgroundColor: 'background.paper',
                  opacity: 0.75,

                  '&:hover': {
                    opacity: 1,
                    backgroundColor: 'background.paper',
                  },
                }}
                onClick={
                  ()=>{
                    chartRef.current.priceScale("right").setAutoScale(true);
                    requestAnimationFrame(()=>{
                      chartRef.current.priceScale("right").setAutoScale(false);
                    })
                  }
                }
              >
                <VerticalAlignCenterIcon/>
              </IconButton>
          </Tooltip>
    </>
  )
}


function Chart({chartId, destroyChart, pane}){
  /*console.log("CHART RENDER:", {
        chartId,
        pane
    });*/
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const watermarkRef = useRef(null);

  const fpRef = useRef(new FootprintPrimitive(chartId))
  //console.count("chart")
  function handleDestroyChart(){
    destroyChart(chartId, pane);
  }
  const setChartReady = useChartStore(s=>s.setChartReady);

  const setDisplaySwings = useSwingStore(s=>s.setDisplaySwings);
  const setTimeVisibleRange = useSwingStore(s=>s.setTimeVisibleRange);
  
  useEffect(
    ()=>{
      /*console.log("CHART EFFECT/MOUNT:", {
        chartId,
        pane
    });*/
      setDisplaySwings(chartId, false)
      const rect = containerRef.current.getBoundingClientRect();
      const chart = createChart(containerRef.current,
            {
                width: rect.width,
                height: rect.height,
                layout: {
                    textColor: "white",
                    background: {
                        color: "#0b0b0b",
                    },
                },

                timeScale: {
                    borderColor: "#2a2e39",
                    timeVisible: true,
                    secondsVisible: false,
                },
            })
      watermarkRef.current = createTextWatermark(
          chart.panes()[0],
          {
              horzAlign: "center",
              vertAlign: "center",
              lines: [
                  {
                      text: "No data available",
                      color: "rgba(255,255,255,0.35)",
                      fontSize: 20,
                  },
              ],
          }
      );
      //console.dir(chart.timeScale())
      const tRHandler = (range) => {
            if (!range) return;

            setTimeVisibleRange(chartId,range.from, range.to)
      }
      chart.timeScale().subscribeVisibleTimeRangeChange(tRHandler);
    
      chartRef.current = chart;
       /*console.log("CHART CREATED:", {
        chartId,
        chartRef: chartRef.current
    });*/
      const unsub = inferTrend();
      setChartReady(chartId,true)
      const resize = new ResizeObserver((entries) => {
        const entry = entries[0];

        const { width, height } = entry.contentRect;

          if (width > 0 && height > 0) {
              chart.resize(width, height);
          }
      });

    
      
      resize.observe(containerRef.current);
       
      return ()=>{
        /*console.log("CHART CLEANUP START:", {
            chartId,
            pane,
            chartRef: chartRef.current
        });*/
        chart.timeScale().unsubscribeVisibleTimeRangeChange(tRHandler)
        watermarkRef.current?.detach?.();
        watermarkRef.current = null;
        chart.remove();
        resize.disconnect();
        setChartReady(chartId,false);
        chartRef.current=null;
        unsub()
        
        /*console.log("CHART CLEANUP END:", {
            chartId,
            chartRef: chartRef.current
        });*/
      }
    },[]
  )
  
  return (
    <Box
      sx={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      

      <Box
        ref={containerRef}
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          width: "100%",
          position:"relative",
        }}
      >
        <ChartControls chartId={chartId} handleDestroyChart={handleDestroyChart}/>
        {//!dataState.data && <NoData symbol={dataState.symbol} tf={dataState.tf}/>
        }
        <ChartScroll chartRef={chartRef}/>
        <DrawingLayer chartId={chartId} paneId={pane} chartRef={chartRef}
        containerRef={containerRef}/>
      </Box>
      <ChartSeries chartId={chartId} chartRef={chartRef} fpRef={fpRef}/>
      <ChartData chartId={chartId} fpRef={fpRef}  chartRef={chartRef}
       containerRef={containerRef} watermarkRef={watermarkRef}/>
      
    </Box>
  )

}


export default function ChartManager({chartId, destroyChart, pane}) {
  
 
    return (
        <Box
        
            sx={{
                width: "100%",
                height: "100%",
                minHeight: 0,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
            }}
        >
            
            

            
                {
                <Chart key={chartId} chartId={chartId} destroyChart={destroyChart} pane={pane}/>
                }
                
            
        </Box>
    )
}